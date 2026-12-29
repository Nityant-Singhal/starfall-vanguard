// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import './ui/styles.css';
import { GameApp } from './ui/app';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const uiRoot = document.getElementById('ui-root');

if (!canvas || !uiRoot) {
  throw new Error('Missing root mount elements for Starfall Vanguard.');
}

new GameApp(canvas, uiRoot);
