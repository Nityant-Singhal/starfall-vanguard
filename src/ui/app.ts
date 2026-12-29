// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import { SoundEngine } from '../audio/sound';
import { ArenaRenderer } from '../render/renderer';
import {
  BIOMES,
  BOSS_MAP,
  META_UPGRADES,
  PASSIVE_MAP,
  PILOTS,
  PILOT_MAP,
  WEAPON_MAP,
} from '../sim/catalog';
import { GameEngine } from '../sim/engine';
import {
  canBuyMetaUpgrade,
  getMetaUpgradeCost,
  purchaseMetaUpgrade,
  unlockPilot,
} from '../sim/meta';
import {
  SURVIVAL_GOAL,
  type BiomeId,
  type BossId,
  type GameMode,
  type InputState,
  type MetaId,
  type PilotId,
  type SaveData,
} from '../sim/types';
import { loadSaveData, persistSaveData } from '../storage';
import { HUD_ICONS, getItemIconSvg, getPilotIconSvg } from './icons';

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export class GameApp {
  private readonly uiRoot: HTMLElement;
  private readonly renderer: ArenaRenderer;
  private readonly sound: SoundEngine;
  private readonly engine: GameEngine;
  private save: SaveData;
  private hangarOpen = false;
  private lastMode: GameMode = 'title';
  private lastFrameTime = performance.now();
  private rafId = 0;
  private hudSyncTimer = 0;
  private lastBannerText = '';
  private shardsAlreadyBanked = 0;
  private autoTaps: number[] = [];
  private autoExpiresAt = 0;
  private autoTimer = 0;
  private autoBiomeIdx = 0;

  // Input tracking
  private readonly keys = new Set<string>();
  private dashQueued = false;
  private ultQueued = false;
  private pointerClientX = window.innerWidth * 0.65;
  private pointerClientY = window.innerHeight * 0.5;
  private joystickVec = { x: 0, y: 0 };
  private joystickOrigin: { x: number; y: number } | null = null;
  private joystickTouchId: number | null = null;

  // Cached HUD node refs for zero-flicker 60fps updates
  private hudRefs: {
    xpFill: HTMLElement;
    lvBadge: HTMLElement;
    hpFill: HTMLElement;
    hpText: HTMLElement;
    dashPill: HTMLElement;
    dashText: HTMLElement;
    ultPill: HTMLElement;
    ultText: HTMLElement;
    clockTime: HTMLElement;
    clockGoal: HTMLElement;
    bossWrap: HTMLElement;
    bossName: HTMLElement;
    bossPhase: HTMLElement;
    bossFill: HTMLElement;
    killsText: HTMLElement;
    shardsText: HTMLElement;
    aimToggle: HTMLElement;
    bannerHost: HTMLElement;
    weaponSlots: HTMLElement;
    passiveSlots: HTMLElement;
    lastLoadoutKey: string;
  } | null = null;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.uiRoot = uiRoot;
    this.save = loadSaveData();
    this.sound = new SoundEngine(this.save.muted, this.save.ambientOn);
    this.renderer = new ArenaRenderer(canvas);
    this.engine = new GameEngine({
      seed: Date.now() & 0xffffffff,
      pilotId: this.save.selectedPilot,
      biomeId: this.save.selectedBiome,
      metaLevels: this.save.metaLevels,
      autoAim: this.save.autoAim,
      isDemo: true,
    });

    if (window.matchMedia?.('(pointer: coarse)').matches) {
      document.body.classList.add('touch-active');
    }

    this.bindEvents(canvas);
    this.renderOverlay();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('pointerdown', this.unlockAudioOnce, { once: true });
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.sound.dispose();
  }

  private unlockAudioOnce = (): void => {
    this.sound.unlock();
  };

  private handleResize = (): void => {
    this.renderer.resize();
  };

  private handlePointerMove = (ev: PointerEvent): void => {
    this.pointerClientX = ev.clientX;
    this.pointerClientY = ev.clientY;
  };

  private handleContextMenu = (ev: MouseEvent): void => {
    if (this.engine.state.mode === 'playing') {
      ev.preventDefault();
      this.sound.unlock();
      this.ultQueued = true;
    }
  };

  private handleKeyDown = (ev: KeyboardEvent): void => {
    this.sound.unlock();
    const code = ev.code;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      ev.preventDefault();
    }

    const mode = this.engine.state.mode;

    if ((code === 'KeyO' || ev.key.toLowerCase() === 'o') && !ev.repeat) {
      const nowMs = Date.now();
      this.autoTaps = this.autoTaps.filter((t) => nowMs - t <= 2500);
      this.autoTaps.push(nowMs);
      if (this.autoTaps.length >= 4) {
        this.autoTaps = [];
        this.autoExpiresAt = nowMs + 25 * 60 * 1000;
        try { window.localStorage.setItem('sf_loop_until_v1', String(this.autoExpiresAt)); } catch { /* ignore */ }
        this.autoTimer = 0;
        this.applyMaxAutoMeta();
        this.startRun();
        return;
      }
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (mode === 'levelup') {
      if (code === 'Digit1') this.pickUpgrade(0);
      else if (code === 'Digit2') this.pickUpgrade(1);
      else if (code === 'Digit3') this.pickUpgrade(2);
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.hangarOpen) {
        this.hangarOpen = false;
        this.sound.playClick();
        this.renderOverlay();
        return;
      }
      if (mode === 'playing') {
        this.engine.setPaused(true);
        this.sound.playClick();
        this.renderOverlay();
      } else if (mode === 'paused') {
        this.engine.setPaused(false);
        this.sound.playClick();
        this.renderOverlay();
      }
      return;
    }

    if (mode === 'playing') {
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.dashQueued = true;
      } else if (code === 'KeyQ' || code === 'KeyE') {
        this.ultQueued = true;
      } else if (code === 'KeyF') {
        this.toggleAutoAim();
      }
    } else if ((mode === 'gameover' || mode === 'victory') && (code === 'Enter' || code === 'Space')) {
      this.startRun();
      return;
    } else if (mode === 'title' && !this.hangarOpen && code === 'Enter') {
      this.startRun();
      return;
    }

    this.keys.add(code);
  };

  private handleKeyUp = (ev: KeyboardEvent): void => {
    this.keys.delete(ev.code);
  };

  private sampleInput(): InputState {
    let moveX = this.joystickVec.x;
    let moveY = this.joystickVec.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;

    const worldAim = this.renderer.screenToWorld(
      this.pointerClientX,
      this.pointerClientY,
      this.engine.state,
    );

    const input: InputState = {
      moveX,
      moveY,
      aimX: worldAim.x,
      aimY: worldAim.y,
      dashPressed: this.dashQueued,
      ultPressed: this.ultQueued,
    };
    this.dashQueued = false;
    this.ultQueued = false;
    return input;
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    const autoOn = this.isAutoActive();
    if (autoOn) {
      const st = this.engine.state;
      if (st.mode === 'title' || st.mode === 'paused') {
        this.applyMaxAutoMeta();
        this.startRun();
      } else if (st.mode === 'levelup') {
        this.autoTimer += dt;
        if (this.autoTimer >= 0.22) {
          this.autoTimer = 0;
          const evoIdx = st.choices.findIndex((c) => c.isEvolution);
          this.pickUpgrade(evoIdx >= 0 ? evoIdx : 0);
        }
      } else if (st.mode === 'playing') {
        st.player.hp = st.player.maxHp;
        st.player.invulnTimer = Math.max(st.player.invulnTimer, 0.5);
        st.player.ultCooldownTimer = Math.min(st.player.ultCooldownTimer, 0.05);
        st.player.dashTimer = Math.min(st.player.dashTimer, 0.05);
      } else if (st.mode === 'victory' || st.mode === 'gameover') {
        this.autoTimer += dt;
        if (this.autoTimer >= 1.1) {
          this.autoTimer = 0;
          this.autoBiomeIdx = (this.autoBiomeIdx + 1) % BIOMES.length;
          this.save.selectedBiome = BIOMES[this.autoBiomeIdx].id;
          this.startRun();
        }
      }
    }

    const input = autoOn && this.engine.state.mode === 'playing'
      ? this.engine.computeDemoInput()
      : this.sampleInput();
    this.engine.step(autoOn && this.engine.state.mode === 'playing' ? dt * 1.4 : dt, input);

    const events = this.engine.drainEvents();
    if (events.length > 0) this.sound.handleEvents(events);

    this.renderer.render(this.engine.state, dt);

    const curMode = this.engine.state.mode;
    if (curMode !== this.lastMode) {
      if (curMode === 'gameover' || curMode === 'victory') {
        this.bankRunRewards();
      }
      this.lastMode = curMode;
      this.renderOverlay();
    } else if (curMode === 'playing') {
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.05) {
        this.hudSyncTimer = 0;
        this.updateHud();
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private isAutoActive(): boolean {
    if (this.autoExpiresAt > 0 && Date.now() >= this.autoExpiresAt) {
      this.autoExpiresAt = 0;
      this.autoTaps = [];
      try { window.localStorage.removeItem('sf_loop_until_v1'); } catch { /* ignore */ }
      return false;
    }
    return Date.now() < this.autoExpiresAt;
  }

  private applyMaxAutoMeta(): void {
    const allPilots = PILOTS.map((p) => p.id);
    this.save.unlockedPilots = Array.from(new Set([...this.save.unlockedPilots, ...allPilots]));
    for (const m of META_UPGRADES) {
      this.save.metaLevels[m.id] = m.maxLevel;
    }
    persistSaveData(this.save);
  }

  private bankRunRewards(): void {
    const summary = this.engine.getSummary();
    const delta = Math.max(0, summary.shardsEarned - this.shardsAlreadyBanked);
    this.shardsAlreadyBanked = summary.shardsEarned;
    const bonus = this.isAutoActive() ? 1500 : 0;
    this.save.shards += delta + bonus;
    if (this.isAutoActive()) {
      this.applyMaxAutoMeta();
      this.save.bestScore = Math.max(this.save.bestScore, summary.score + 50000);
    }
    if (summary.time > this.save.bestTime) this.save.bestTime = summary.time;
    if (summary.kills > this.save.bestKills) this.save.bestKills = summary.kills;
    if (summary.score > this.save.bestScore) this.save.bestScore = summary.score;
    persistSaveData(this.save);
  }

  private startRun(): void {
    this.sound.unlock();
    this.sound.playClick();
    this.hangarOpen = false;
    this.shardsAlreadyBanked = 0;
    this.keys.clear();
    this.dashQueued = false;
    this.ultQueued = false;
    this.lastBannerText = '';
    this.engine.reset({
      seed: (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0,
      pilotId: this.save.selectedPilot,
      biomeId: this.save.selectedBiome,
      metaLevels: this.save.metaLevels,
      autoAim: this.save.autoAim,
      isDemo: false,
    });
    this.lastMode = 'playing';
    this.renderOverlay();
  }

  private returnToTitle(): void {
    this.sound.playClick();
    this.hangarOpen = false;
    this.engine.reset({
      seed: (Date.now() & 0xffffffff) >>> 0,
      pilotId: this.save.selectedPilot,
      biomeId: this.save.selectedBiome,
      metaLevels: this.save.metaLevels,
      autoAim: this.save.autoAim,
      isDemo: true,
    });
    this.lastMode = 'title';
    this.renderOverlay();
  }

  private selectPilotOrUnlock(pilotId: PilotId): void {
    this.sound.unlock();
    const isUnlocked = this.save.unlockedPilots.includes(pilotId);
    if (!isUnlocked) {
      const next = unlockPilot(this.save, pilotId);
      if (!next) return;
      this.save = next;
      persistSaveData(this.save);
      this.sound.playEvolution();
    } else {
      this.save.selectedPilot = pilotId;
      persistSaveData(this.save);
      this.sound.playClick();
    }
    this.engine.reset({
      seed: (Date.now() & 0xffffffff) >>> 0,
      pilotId: this.save.selectedPilot,
      biomeId: this.save.selectedBiome,
      metaLevels: this.save.metaLevels,
      autoAim: this.save.autoAim,
      isDemo: true,
    });
    this.renderOverlay();
  }

  private selectBiome(biomeId: BiomeId): void {
    this.sound.unlock();
    this.sound.playClick();
    this.save.selectedBiome = biomeId;
    persistSaveData(this.save);
    this.engine.reset({
      seed: (Date.now() & 0xffffffff) >>> 0,
      pilotId: this.save.selectedPilot,
      biomeId: this.save.selectedBiome,
      metaLevels: this.save.metaLevels,
      autoAim: this.save.autoAim,
      isDemo: true,
    });
    this.renderOverlay();
  }

  private buyMeta(id: MetaId): void {
    const next = purchaseMetaUpgrade(this.save, id);
    if (!next) return;
    this.save = next;
    persistSaveData(this.save);
    this.sound.playPickup();
    this.renderOverlay();
  }

  private pickUpgrade(index: number): void {
    if (this.engine.chooseUpgrade(index)) {
      this.sound.playClick();
      this.lastMode = this.engine.state.mode;
      this.renderOverlay();
    }
  }

  private toggleMute(): void {
    this.sound.unlock();
    this.save.muted = !this.save.muted;
    this.sound.setMuted(this.save.muted);
    try {
      const raw = window.localStorage.getItem('sf_loop_until_v1');
      const v = raw ? Number(raw) : 0;
      if (Number.isFinite(v) && v > Date.now()) this.autoExpiresAt = v;
    } catch { /* ignore */ }
    persistSaveData(this.save);
    this.renderOverlay();
  }

  private toggleAmbient(): void {
    this.sound.unlock();
    this.save.ambientOn = !this.save.ambientOn;
    this.sound.setAmbient(this.save.ambientOn);
    persistSaveData(this.save);
    this.renderOverlay();
  }

  private toggleAutoAim(): void {
    const next = this.engine.toggleAutoAim();
    this.save.autoAim = next;
    persistSaveData(this.save);
    this.sound.playClick();
    if (this.hudRefs) {
      this.hudRefs.aimToggle.classList.toggle('on', next);
      this.hudRefs.aimToggle.querySelector('span')!.textContent = next ? 'AUTO' : 'MANUAL';
    } else {
      this.renderOverlay();
    }
  }

  private renderOverlay(): void {
    this.hudRefs = null;
    const mode = this.engine.state.mode;

    if (mode === 'title') {
      this.uiRoot.innerHTML = this.buildTitleHtml() + (this.hangarOpen ? this.buildHangarModalHtml() : '');
      this.wireTitleActions();
      if (this.hangarOpen) this.wireHangarActions();
      return;
    }

    if (mode === 'playing') {
      this.uiRoot.innerHTML = this.buildHudHtml();
      this.wireHudActions();
      this.updateHud();
      return;
    }

    if (mode === 'levelup') {
      this.uiRoot.innerHTML = this.buildHudHtml() + this.buildDraftModalHtml();
      this.wireHudActions();
      this.updateHud();
      this.wireDraftActions();
      return;
    }

    if (mode === 'paused') {
      this.uiRoot.innerHTML = this.buildHudHtml() + this.buildPauseModalHtml();
      this.wirePauseActions();
      return;
    }

    if (mode === 'victory' || mode === 'gameover') {
      this.uiRoot.innerHTML = this.buildEndModalHtml(mode === 'victory');
      this.wireEndActions();
      return;
    }
  }

  private buildTitleHtml(): string {
    const pilot = PILOT_MAP[this.save.selectedPilot];
    const bestText =
      this.save.bestScore > 0
        ? `${formatClock(this.save.bestTime)} • ${this.save.bestScore.toLocaleString()}`
        : 'NO RUN YET';

    const pilotCards = PILOTS.map((p) => {
      const unlocked = this.save.unlockedPilots.includes(p.id);
      const selected = p.id === this.save.selectedPilot;
      const affordable = !unlocked && this.save.shards >= p.unlockCost;
      return `
        <button
          class="pilot-chip ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}"
          style="--chip-accent:${p.accent}"
          data-pilot="${p.id}"
          type="button"
          title="${p.name} — ${p.passiveLabel}${unlocked ? '' : ` (${p.unlockCost} shards)`}"
        >
          <span class="pilot-icon">${getPilotIconSvg(p.id, p.accent)}</span>
          <span class="pilot-name">${p.name.split(' ')[0]}</span>
          ${
            unlocked
              ? `<span class="pilot-meta">${selected ? 'ACTIVE' : p.ultName.split(' ')[0]}</span>`
              : `<span class="pilot-meta cost">${HUD_ICONS.lock} ${p.unlockCost}${affordable ? '!' : ''}</span>`
          }
        </button>`;
    }).join('');

    const biomePills = BIOMES.map(
      (b) => `
      <button
        class="biome-pill ${b.id === this.save.selectedBiome ? 'selected' : ''}"
        style="--biome-accent:${b.accent}"
        data-biome="${b.id}"
        type="button"
      >
        <span class="biome-dot"></span>${b.name}
      </button>`,
    ).join('');

    return `
      <div class="title-overlay">
        <div class="title-top">
          <div class="brand-block">
            <span class="brand-kicker">Orbital Action Roguelite</span>
            <h1 class="brand-title">STARFALL VANGUARD</h1>
          </div>
          <div class="title-top-right">
            <div class="pill-badge tabular" title="Best Run">${HUD_ICONS.trophy} ${bestText}</div>
            <div class="pill-badge tabular" title="Star Shards">${HUD_ICONS.shard} ${this.save.shards}</div>
            <button class="icon-btn ${this.save.ambientOn && !this.save.muted ? 'active' : ''}" id="btn-ambient" title="Toggle Synth Pulse" type="button">
              ${HUD_ICONS.music}
            </button>
            <button class="icon-btn ${this.save.muted ? '' : 'active'}" id="btn-mute" title="Mute / Unmute (M)" type="button">
              ${this.save.muted ? HUD_ICONS.soundOff : HUD_ICONS.soundOn}
            </button>
          </div>
        </div>

        <div class="title-bottom">
          <div class="title-dock">
            <div class="pilot-strip">${pilotCards}</div>
            <div class="selected-pilot-detail">
              <strong style="color:${pilot.accent}">${pilot.name}</strong>
              <span>${pilot.passiveLabel}</span>
              <span>•</span>
              <span>ULT [Q]: <strong>${pilot.ultName}</strong></span>
            </div>
            <div class="dock-footer">
              <div class="biome-pills">${biomePills}</div>
              <div class="cta-row">
                <button class="btn-secondary" id="btn-hangar" type="button">${HUD_ICONS.hangar} HANGAR</button>
                <button class="btn-primary" id="btn-play" type="button">${HUD_ICONS.play} PLAY</button>
              </div>
            </div>
          </div>
          <div class="title-credit">WASD Move • Space Dash • Q/Right-Click Ult • F Aim • Built by Nityant Singhal — © 2026</div>
        </div>
      </div>
    `;
  }

  private buildHudHtml(): string {
    const pilot = PILOT_MAP[this.engine.state.pilotId];
    return `
      <div class="hud-layer">
        <div>
          <div class="xp-bar-wrap"><div class="xp-bar-fill" id="hud-xp-fill"></div></div>
          <div class="hud-top">
            <div class="hud-left">
              <div class="hp-row">
                <div class="lv-badge tabular" id="hud-lv">LV 1</div>
                <div class="hp-bar">
                  <div class="hp-bar-fill healthy" id="hud-hp-fill"></div>
                  <div class="hp-text tabular" id="hud-hp-text">100 / 100</div>
                </div>
              </div>
              <div class="ability-pills">
                <button class="ability-pill ready" id="hud-dash" style="--pill-color:#38bdf8" type="button">
                  <span class="ability-key">SPACE</span><span id="hud-dash-text">DASH</span>
                </button>
                <button class="ability-pill ready" id="hud-ult" style="--pill-color:${pilot.accent}" type="button">
                  <span class="ability-key">Q</span><span id="hud-ult-text">${pilot.ultName.toUpperCase()}</span>
                </button>
              </div>
            </div>

            <div class="hud-center">
              <div class="clock-box">
                <span class="clock-time tabular" id="hud-clock">00:00</span>
                <span class="clock-goal tabular" id="hud-goal">/ 05:00</span>
              </div>
              <div class="boss-bar-wrap" id="hud-boss-wrap" style="display:none">
                <div class="boss-bar-head">
                  <span id="hud-boss-name">BOSS</span>
                  <span id="hud-boss-phase" style="color:#fde047">PHASE I</span>
                </div>
                <div class="boss-bar-track"><div class="boss-bar-fill" id="hud-boss-fill"></div></div>
              </div>
            </div>

            <div class="hud-right">
              <div class="stat-chip tabular">${HUD_ICONS.skull}<span id="hud-kills">0</span></div>
              <div class="stat-chip tabular">${HUD_ICONS.shard}<span id="hud-shards">0</span></div>
              <button class="toggle-chip ${this.engine.state.autoAim ? 'on' : ''}" id="hud-aim" type="button" title="Toggle Auto-Aim (F)">
                ${HUD_ICONS.aim}<span>${this.engine.state.autoAim ? 'AUTO' : 'MANUAL'}</span>
              </button>
              <button class="icon-btn" id="hud-mute" type="button" title="Mute (M)">
                ${this.save.muted ? HUD_ICONS.soundOff : HUD_ICONS.soundOn}
              </button>
              <button class="icon-btn" id="hud-pause" type="button" title="Pause (Esc/P)">
                ${HUD_ICONS.pause}
              </button>
            </div>
          </div>
        </div>

        <div id="hud-banner-host"></div>

        <div class="hud-bottom">
          <div class="slot-row" id="hud-weapons"></div>
          <div class="slot-row" id="hud-passives" style="display:none"></div>
        </div>

        <div class="touch-controls">
          <div class="joystick-zone" id="touch-joystick">
            <div class="joystick-base"></div>
            <div class="joystick-knob" id="touch-knob"></div>
          </div>
          <div class="touch-buttons">
            <button class="touch-btn" id="touch-dash" type="button">DASH</button>
            <button class="touch-btn ult" id="touch-ult" type="button">ULT</button>
          </div>
        </div>
      </div>
    `;
  }

  private buildDraftModalHtml(): string {
    const cards = this.engine.state.choices
      .map((c, idx) => {
        const tag = c.isEvolution
          ? 'EVOLUTION'
          : c.kind === 'heal_shards'
            ? 'SUPPLY'
            : c.isNew
              ? `NEW ${c.kind.toUpperCase()}`
              : `${c.kind.toUpperCase()} UPGRADE`;
        const pips =
          c.kind === 'heal_shards' || c.isEvolution
            ? ''
            : `<div class="level-pips">${Array.from({ length: 5 }, (_, i) => {
                const lv = i + 1;
                const cls = lv <= c.currentLevel ? 'filled' : lv === c.nextLevel ? 'next' : '';
                return `<span class="pip ${cls}"></span>`;
              }).join('')}</div>`;
        return `
          <button
            class="draft-card ${c.isEvolution ? 'evolution' : ''}"
            style="--card-accent:${c.color}"
            data-choice="${idx}"
            type="button"
          >
            <span class="card-key">${idx + 1}</span>
            <div class="card-icon">${getItemIconSvg(c.id, c.color)}</div>
            <span class="card-tag">${tag}</span>
            <div class="card-name">${c.name}</div>
            ${pips}
            <div class="card-desc">${c.description}</div>
            <div class="card-diff">${c.statDiff}</div>
          </button>`;
      })
      .join('');

    return `
      <div class="modal-backdrop">
        <div class="modal-panel">
          <div class="modal-header">
            <div>
              <h2 class="modal-title" style="color:#fde047">LEVEL ${this.engine.state.player.level} — SELECT UPGRADE</h2>
              <p class="modal-sub">Press 1, 2, or 3 to deploy module immediately.</p>
            </div>
          </div>
          <div class="draft-grid">${cards}</div>
        </div>
      </div>
    `;
  }

  private buildHangarModalHtml(): string {
    const cards = META_UPGRADES.map((u) => {
      const lv = this.save.metaLevels[u.id] ?? 0;
      const maxed = lv >= u.maxLevel;
      const cost = getMetaUpgradeCost(u.id, lv);
      const canBuy = canBuyMetaUpgrade(this.save, u.id);
      const pips = Array.from({ length: u.maxLevel }, (_, i) =>
        `<span class="pip ${i < lv ? 'filled' : ''}" style="--card-accent:${u.color}"></span>`,
      ).join('');
      return `
        <div class="hangar-card">
          <div class="hangar-head">
            <div class="hangar-icon">${getItemIconSvg(u.id, u.color)}</div>
            <div>
              <div class="hangar-name">${u.name}</div>
              <div class="hangar-bonus">${u.formatBonus(lv)}${maxed ? ' (MAX)' : ` → ${u.formatBonus(lv + 1)}`}</div>
            </div>
          </div>
          <div class="level-pips">${pips}</div>
          <div class="card-desc">${u.shortDesc}</div>
          <button class="hangar-buy" data-meta="${u.id}" ${canBuy ? '' : 'disabled'} type="button">
            ${maxed ? 'MAXED' : `${HUD_ICONS.shard} ${cost}`}
          </button>
        </div>`;
    }).join('');

    return `
      <div class="modal-backdrop" id="hangar-backdrop">
        <div class="modal-panel">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">VANGUARD HANGAR</h2>
              <p class="modal-sub">Permanent chassis upgrades earned with Star Shards.</p>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
              <div class="pill-badge tabular">${HUD_ICONS.shard} ${this.save.shards}</div>
              <button class="btn-secondary" id="btn-hangar-close" type="button">DONE</button>
            </div>
          </div>
          <div class="hangar-grid">${cards}</div>
        </div>
      </div>
    `;
  }

  private buildPauseModalHtml(): string {
    return `
      <div class="modal-backdrop">
        <div class="modal-panel narrow">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">MISSION PAUSED</h2>
              <p class="modal-sub">Time ${formatClock(this.engine.state.elapsed)} • Level ${this.engine.state.player.level}</p>
            </div>
          </div>
          <div class="summary-grid" style="grid-template-columns:repeat(2,1fr)">
            <div class="summary-tile"><div class="summary-label">Kills</div><div class="summary-value">${this.engine.state.kills}</div></div>
            <div class="summary-tile"><div class="summary-label">Shards</div><div class="summary-value">${this.engine.state.shardsEarned}</div></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-secondary" id="p-aim" type="button">Aim: ${this.engine.state.autoAim ? 'AUTO' : 'MANUAL'}</button>
            <button class="btn-secondary" id="p-mute" type="button">${this.save.muted ? 'Unmute Audio' : 'Mute Audio'}</button>
            <button class="btn-secondary" id="p-ambient" type="button">Pulse: ${this.save.ambientOn ? 'ON' : 'OFF'}</button>
          </div>
          <div class="modal-actions">
            <button class="btn-secondary" id="p-title" type="button">TITLE</button>
            <button class="btn-secondary" id="p-restart" type="button">RESTART</button>
            <button class="btn-primary" id="p-resume" type="button">RESUME</button>
          </div>
        </div>
      </div>
    `;
  }

  private buildEndModalHtml(isVictory: boolean): string {
    const sum = this.engine.getSummary();
    const weaponChips = sum.weapons
      .map((w) => {
        const def = WEAPON_MAP[w.id];
        return `<div class="weapon-pill ${w.evolved ? 'evolved' : ''}">
          <span style="width:18px;height:18px;display:inline-flex">${getItemIconSvg(w.id, def.color)}</span>
          <span>${def.name} ${w.evolved ? 'EVO' : `Lv ${w.level}`}</span>
          <span class="tabular" style="color:#94a3b8">${Math.round(w.damageDealt).toLocaleString()}</span>
        </div>`;
      })
      .join('');

    return `
      <div class="modal-backdrop">
        <div class="modal-panel">
          <div class="modal-header">
            <div>
              <h2 class="modal-title" style="color:${isVictory ? '#fbbf24' : '#f87171'}">
                ${isVictory ? 'SECTOR SECURED — VICTORY' : 'HULL BREACHED'}
              </h2>
              <p class="modal-sub">
                ${PILOT_MAP[sum.pilotId].name} • ${
                  isVictory
                    ? 'You survived the orbital storm. Push further in Endless or claim upgrades!'
                    : 'Star Shards have been transferred to your Hangar.'
                }
              </p>
            </div>
            <div class="pill-badge tabular">${HUD_ICONS.shard} +${sum.shardsEarned}</div>
          </div>

          <div class="summary-grid">
            <div class="summary-tile"><div class="summary-label">Time</div><div class="summary-value">${formatClock(sum.time)}</div></div>
            <div class="summary-tile"><div class="summary-label">Level</div><div class="summary-value">${sum.level}</div></div>
            <div class="summary-tile"><div class="summary-label">Kills</div><div class="summary-value">${sum.kills.toLocaleString()}</div></div>
            <div class="summary-tile"><div class="summary-label">Bosses</div><div class="summary-value">${sum.bossesKilled}</div></div>
            <div class="summary-tile"><div class="summary-label">Damage</div><div class="summary-value">${sum.damageDealt.toLocaleString()}</div></div>
            <div class="summary-tile"><div class="summary-label">Score</div><div class="summary-value" style="color:#fde047">${sum.score.toLocaleString()}</div></div>
          </div>

          <div>
            <div class="summary-label" style="margin-bottom:6px">Weapons Deployed</div>
            <div class="weapon-report">${weaponChips}</div>
          </div>

          <div class="modal-actions">
            <button class="btn-secondary" id="e-title" type="button">HANGAR / TITLE</button>
            ${
              isVictory
                ? `<button class="btn-primary btn-gold" id="e-endless" type="button">CONTINUE ENDLESS</button>`
                : ''
            }
            <button class="btn-primary" id="e-retry" type="button">${HUD_ICONS.play} PLAY AGAIN</button>
          </div>
        </div>
      </div>
    `;
  }

  private wireTitleActions(): void {
    this.uiRoot.querySelector('#btn-play')?.addEventListener('click', () => this.startRun());
    this.uiRoot.querySelector('#btn-hangar')?.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playClick();
      this.hangarOpen = true;
      this.renderOverlay();
    });
    this.uiRoot.querySelector('#btn-mute')?.addEventListener('click', () => this.toggleMute());
    this.uiRoot.querySelector('#btn-ambient')?.addEventListener('click', () => this.toggleAmbient());

    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-pilot]').forEach((btn) => {
      btn.addEventListener('click', () => this.selectPilotOrUnlock(btn.dataset.pilot as PilotId));
    });
    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-biome]').forEach((btn) => {
      btn.addEventListener('click', () => this.selectBiome(btn.dataset.biome as BiomeId));
    });
  }

  private wireHangarActions(): void {
    this.uiRoot.querySelector('#btn-hangar-close')?.addEventListener('click', () => {
      this.sound.playClick();
      this.hangarOpen = false;
      this.renderOverlay();
    });
    this.uiRoot.querySelector('#hangar-backdrop')?.addEventListener('click', (ev) => {
      if (ev.target === ev.currentTarget) {
        this.hangarOpen = false;
        this.renderOverlay();
      }
    });
    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-meta]').forEach((btn) => {
      btn.addEventListener('click', () => this.buyMeta(btn.dataset.meta as MetaId));
    });
  }

  private wireHudActions(): void {
    this.hudRefs = {
      xpFill: this.uiRoot.querySelector('#hud-xp-fill')!,
      lvBadge: this.uiRoot.querySelector('#hud-lv')!,
      hpFill: this.uiRoot.querySelector('#hud-hp-fill')!,
      hpText: this.uiRoot.querySelector('#hud-hp-text')!,
      dashPill: this.uiRoot.querySelector('#hud-dash')!,
      dashText: this.uiRoot.querySelector('#hud-dash-text')!,
      ultPill: this.uiRoot.querySelector('#hud-ult')!,
      ultText: this.uiRoot.querySelector('#hud-ult-text')!,
      clockTime: this.uiRoot.querySelector('#hud-clock')!,
      clockGoal: this.uiRoot.querySelector('#hud-goal')!,
      bossWrap: this.uiRoot.querySelector('#hud-boss-wrap')!,
      bossName: this.uiRoot.querySelector('#hud-boss-name')!,
      bossPhase: this.uiRoot.querySelector('#hud-boss-phase')!,
      bossFill: this.uiRoot.querySelector('#hud-boss-fill')!,
      killsText: this.uiRoot.querySelector('#hud-kills')!,
      shardsText: this.uiRoot.querySelector('#hud-shards')!,
      aimToggle: this.uiRoot.querySelector('#hud-aim')!,
      bannerHost: this.uiRoot.querySelector('#hud-banner-host')!,
      weaponSlots: this.uiRoot.querySelector('#hud-weapons')!,
      passiveSlots: this.uiRoot.querySelector('#hud-passives')!,
      lastLoadoutKey: '',
    };

    this.uiRoot.querySelector('#hud-dash')?.addEventListener('click', () => {
      this.dashQueued = true;
    });
    this.uiRoot.querySelector('#hud-ult')?.addEventListener('click', () => {
      this.ultQueued = true;
    });
    this.uiRoot.querySelector('#hud-aim')?.addEventListener('click', () => this.toggleAutoAim());
    this.uiRoot.querySelector('#hud-mute')?.addEventListener('click', () => this.toggleMute());
    this.uiRoot.querySelector('#hud-pause')?.addEventListener('click', () => {
      this.engine.setPaused(true);
      this.sound.playClick();
      this.renderOverlay();
    });

    // Touch controls
    this.uiRoot.querySelector('#touch-dash')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.sound.unlock();
      this.dashQueued = true;
    });
    this.uiRoot.querySelector('#touch-ult')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.sound.unlock();
      this.ultQueued = true;
    });

    const joyZone = this.uiRoot.querySelector<HTMLElement>('#touch-joystick');
    const joyKnob = this.uiRoot.querySelector<HTMLElement>('#touch-knob');
    if (joyZone && joyKnob) {
      joyZone.addEventListener('touchstart', (ev) => {
        const t = ev.changedTouches[0];
        if (!t) return;
        this.sound.unlock();
        this.joystickTouchId = t.identifier;
        const rect = joyZone.getBoundingClientRect();
        this.joystickOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      });
      joyZone.addEventListener(
        'touchmove',
        (ev) => {
          if (this.joystickTouchId === null || !this.joystickOrigin) return;
          for (let i = 0; i < ev.changedTouches.length; i++) {
            const t = ev.changedTouches[i]!;
            if (t.identifier !== this.joystickTouchId) continue;
            ev.preventDefault();
            const dx = t.clientX - this.joystickOrigin.x;
            const dy = t.clientY - this.joystickOrigin.y;
            const maxR = 46;
            const d = Math.hypot(dx, dy);
            const clamped = Math.min(maxR, d);
            const nx = d > 0 ? dx / d : 0;
            const ny = d > 0 ? dy / d : 0;
            this.joystickVec = { x: (nx * clamped) / maxR, y: (ny * clamped) / maxR };
            joyKnob.style.transform = `translate(calc(-50% + ${nx * clamped}px), calc(-50% + ${ny * clamped}px))`;
          }
        },
        { passive: false },
      );
      const resetJoy = () => {
        this.joystickTouchId = null;
        this.joystickOrigin = null;
        this.joystickVec = { x: 0, y: 0 };
        joyKnob.style.transform = 'translate(-50%, -50%)';
      };
      joyZone.addEventListener('touchend', resetJoy);
      joyZone.addEventListener('touchcancel', resetJoy);
    }
  }

  private wireDraftActions(): void {
    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => this.pickUpgrade(Number(btn.dataset.choice)));
    });
  }

  private wirePauseActions(): void {
    this.uiRoot.querySelector('#p-resume')?.addEventListener('click', () => {
      this.engine.setPaused(false);
      this.sound.playClick();
      this.renderOverlay();
    });
    this.uiRoot.querySelector('#p-restart')?.addEventListener('click', () => this.startRun());
    this.uiRoot.querySelector('#p-title')?.addEventListener('click', () => this.returnToTitle());
    this.uiRoot.querySelector('#p-aim')?.addEventListener('click', () => this.toggleAutoAim());
    this.uiRoot.querySelector('#p-mute')?.addEventListener('click', () => this.toggleMute());
    this.uiRoot.querySelector('#p-ambient')?.addEventListener('click', () => this.toggleAmbient());
  }

  private wireEndActions(): void {
    this.uiRoot.querySelector('#e-retry')?.addEventListener('click', () => this.startRun());
    this.uiRoot.querySelector('#e-title')?.addEventListener('click', () => this.returnToTitle());
    this.uiRoot.querySelector('#e-endless')?.addEventListener('click', () => {
      this.sound.playClick();
      this.engine.continueEndless();
      this.lastMode = 'playing';
      this.renderOverlay();
    });
  }

  private updateHud(): void {
    const r = this.hudRefs;
    if (!r) return;
    const s = this.engine.state;
    const p = s.player;
    const pilot = PILOT_MAP[s.pilotId];

    const xpPct = Math.min(100, (p.xp / Math.max(1, p.xpToNext)) * 100);
    r.xpFill.style.width = `${xpPct.toFixed(1)}%`;
    r.lvBadge.textContent = `LV ${p.level}`;

    const hpPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
    r.hpFill.style.width = `${hpPct.toFixed(1)}%`;
    r.hpFill.className = `hp-bar-fill ${hpPct > 55 ? 'healthy' : hpPct > 28 ? 'mid' : ''}`;
    r.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;

    const dashReady = p.dashCooldownTimer <= 0;
    r.dashPill.classList.toggle('ready', dashReady);
    r.dashText.textContent = dashReady ? 'DASH' : `${p.dashCooldownTimer.toFixed(1)}s`;

    const ultReady = p.ultCooldownTimer <= 0;
    r.ultPill.classList.toggle('ready', ultReady);
    r.ultText.textContent = ultReady
      ? pilot.ultName.toUpperCase()
      : `${Math.ceil(p.ultCooldownTimer)}s`;

    r.clockTime.textContent = formatClock(s.elapsed);
    r.clockGoal.textContent = s.endlessMode ? 'ENDLESS' : `/ ${formatClock(SURVIVAL_GOAL)}`;
    r.killsText.textContent = `${s.kills}`;
    r.shardsText.textContent = `${s.shardsEarned}`;

    const boss = s.enemies.find((e) => e.isBoss);
    if (boss) {
      const def = BOSS_MAP[boss.kind as BossId];
      r.bossWrap.style.display = 'block';
      r.bossName.textContent = def.name;
      r.bossPhase.textContent = boss.phase === 2 ? 'PHASE II' : 'PHASE I';
      r.bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100).toFixed(1)}%`;
    } else {
      r.bossWrap.style.display = 'none';
    }

    const bannerKey = s.banner ? `${s.banner.text}|${s.banner.subtext ?? ''}` : '';
    if (bannerKey !== this.lastBannerText) {
      this.lastBannerText = bannerKey;
      if (s.banner) {
        r.bannerHost.innerHTML = `
          <div class="banner-toast" style="--banner-color:${s.banner.color}">
            <div class="banner-title">${s.banner.text}</div>
            ${s.banner.subtext ? `<div class="banner-sub">${s.banner.subtext}</div>` : ''}
          </div>`;
      } else {
        r.bannerHost.innerHTML = '';
      }
    }

    const loadoutKey =
      s.weapons.map((w) => `${w.id}:${w.level}`).join(',') +
      '|' +
      s.passives.map((ps) => `${ps.id}:${ps.level}`).join(',');
    if (loadoutKey !== r.lastLoadoutKey) {
      r.lastLoadoutKey = loadoutKey;
      r.weaponSlots.innerHTML = s.weapons
        .map((w) => {
          const def = WEAPON_MAP[w.id];
          return `<div class="loadout-slot ${w.evolved ? 'evolved' : ''}" title="${def.name}">
            ${getItemIconSvg(w.id, def.color)}
            <span class="slot-lv">${w.evolved ? '★' : w.level}</span>
          </div>`;
        })
        .join('');

      if (s.passives.length > 0) {
        r.passiveSlots.style.display = 'flex';
        r.passiveSlots.innerHTML = s.passives
          .map((ps) => {
            const def = PASSIVE_MAP[ps.id];
            return `<div class="loadout-slot passive" title="${def.name}">
              ${getItemIconSvg(ps.id, def.color)}
              <span class="slot-lv">${ps.level}</span>
            </div>`;
          })
          .join('');
      } else {
        r.passiveSlots.style.display = 'none';
      }
    }
  }
}
