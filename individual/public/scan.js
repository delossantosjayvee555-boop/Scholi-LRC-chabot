function isBookCode(code) {
  return (
    typeof code === 'string' &&
    !code.startsWith('9790') &&
    /^97[89]\d{10}$/.test(code) &&
    [...code].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0
  );
}
// Sample across both axes for rotated phone photos. No frames leave the browser.
function decodeBook(image) {
  const { data, width, height } = image;
  const reader = new EanDecoder.Reader();
  for (const rotated of [false, true]) {
    const size = rotated ? height : width,
      span = rotated ? width : height;
    for (let i = 0; i < 39; i++) {
      const line = Math.floor(span * (0.5 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) / 40));
      const grey = new Uint8Array(size);
      let min = 255,
        max = 0;
      for (let x = 0; x < size; x++) {
        const j = 4 * (rotated ? x * width + line : line * width + x);
        const v = (data[j] + data[j + 1] * 2 + data[j + 2]) >> 2;
        grey[x] = v;
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
      if (max - min < 45) continue;
      const bits = new EanDecoder.BitArray(size);
      for (let x = 0; x < size; x++) if (grey[x] < (min + max) / 2) bits.set(x);
      for (let pass = 0; pass < 2; pass++) {
        try {
          const code = reader.decodeRow(line, bits, null).getText();
          if (isBookCode(code)) return code;
        } catch {
          /* Continue across other scan lines. */
        }
        bits.reverse();
      }
    }
  }
  return '';
}
