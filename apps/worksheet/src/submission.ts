import { PDFDocument } from 'pdf-lib';
import type { Raster } from './capture.ts';

export type Format = 'pdf' | 'png' | 'html' | 'report';
function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d')!;
}

export async function submission(images: Raster[], format: Exclude<Format, 'report'>, name: string, fileName: string) {
  const pdf = format === 'pdf' ? await PDFDocument.create() : null;
  const maxWidth = Math.max(480, ...images.map(i => i.width));
  const total = images.reduce((sum, i) => sum + i.height + 54, 0);
  const factor = Math.min(1, 12000 / total, Math.sqrt(12000000 / (maxWidth * total)));
  const png = format === 'png' ? canvas(Math.ceil(maxWidth * factor), Math.ceil(total * factor)) : null;
  if (png) { png.scale(factor, factor); png.fillStyle = '#fff'; png.fillRect(0, 0, maxWidth, total); }
  const html = ['<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><title>Abgabe</title><style>body{margin:0;background:#eee}img{display:block;max-width:100%;margin:12px auto;break-after:page}@media print{img{margin:0}}</style><body>'];
  let top = 0;
  for (const [i, image] of images.entries()) {
    const { width, height, pixels } = image;
    const w = Math.max(480, width), h = height + 54;
    const g = canvas(w, h);
    g.fillStyle = 'white'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#17364c'; g.font = 'bold 19px sans-serif';
    g.fillText(name, 18, 33, w - 136);
    g.font = '16px sans-serif'; g.fillText((i + 1) + ' / ' + images.length, w - 88, 33);
    g.fillStyle = '#bdcbd3'; g.fillRect(0, 52, w, 2);
    g.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), Math.floor((w - width) / 2), 54);
    if (png) { png.drawImage(g.canvas, (maxWidth - w) / 2, top); top += h; }
    else {
      const uri = g.canvas.toDataURL('image/png');
      if (!uri.startsWith('data:image/png;base64,')) throw Error('VISUAL_FAILED');
      if (pdf) {
        const embedded = await pdf.embedPng(uri);
        const scale = 595 / w;
        pdf.addPage([595, h * scale]).drawImage(embedded, { x: 0, y: 0, width: 595, height: h * scale });
      } else html.push('<img alt="Seite ' + (i + 1) + '" src="' + uri + '">');
    }
    g.canvas.width = 0;
  }
  if (pdf) return new File([new Uint8Array(await pdf.save()).buffer], fileName, { type: 'application/pdf' });
  if (png) {
    const blob = await new Promise<Blob>((ok, fail) => png.canvas.toBlob(b => b ? ok(b) : fail(Error('VISUAL_FAILED')), 'image/png'));
    return new File([blob], fileName, { type: 'image/png' });
  }
  return new File([...html, '</body></html>'], fileName, { type: 'text/html' });
}
