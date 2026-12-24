// Pictures for the review photo tests, drawn in a blank page.
async function drawJpeg(ctx, width, height, { noise = false, type = 'image/jpeg' } = {}) {
  const page = await ctx.newPage();
  const url = await page.evaluate(([w, h, noisy, mime]) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#a9814f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c00'; g.fillRect(0, 0, w / 2, h / 2); // red marks the top left
    if (noisy) {
      const d = g.getImageData(0, 0, w, h);
      for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = v; d.data[i + 1] = 255 - v; d.data[i + 2] = (v * 7) % 255; }
      g.putImageData(d, 0, 0);
    }
    return c.toDataURL(mime, 0.9);
  }, [width, height, noise, type]);
  await page.close();
  return Buffer.from(url.split(',')[1], 'base64');
}

// The same JPEG with camera details: an orientation and a hidden text.
function withExif(jpeg, orientation, text = 'SECRETGPS') {
  const desc = Buffer.from(text + '\0');
  const tiff = Buffer.alloc(38);
  tiff.write('MM\0*', 0, 'latin1'); tiff.writeUInt32BE(8, 4); tiff.writeUInt16BE(2, 8);
  tiff.writeUInt16BE(0x010e, 10); tiff.writeUInt16BE(2, 12); tiff.writeUInt32BE(desc.length, 14); tiff.writeUInt32BE(38, 18);
  tiff.writeUInt16BE(0x0112, 22); tiff.writeUInt16BE(3, 24); tiff.writeUInt32BE(1, 26); tiff.writeUInt16BE(orientation, 30);
  const body = Buffer.concat([Buffer.from('Exif\0\0'), tiff, desc]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]); head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}

module.exports = { drawJpeg, withExif };
