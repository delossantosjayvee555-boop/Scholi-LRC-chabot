export const ratio = () => Math.min(devicePixelRatio, {low:0.75,medium:1.25,high:2}[document.querySelector('#quality').value] ?? 1);
