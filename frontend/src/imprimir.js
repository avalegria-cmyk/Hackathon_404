import { registerPlugin } from '@capacitor/core';
import { esApp } from './servidor.js';

// Plugin propio de la APK (android/.../ImprimirPlugin.java): el WebView de Android ignora window.print()
const Imprimir = registerPlugin('Imprimir');

export const imprimir = (titulo = document.title) => (esApp() ? Imprimir.imprimir({ titulo }) : window.print());
