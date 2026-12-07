import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  Table,
  TableRow,
  TableCell,
  WidthType
} from 'docx';
import { saveAs } from 'file-saver';

export interface ImportedQuestion {
  type: 'pg' | 'essay';
  difficulty?: 'mudah' | 'sedang' | 'sukar';
  points?: number;
  question: string;
  questionImage?: string;
  questionImages?: string[];
  options: string[];
  optionImages?: string[];
  answer: string;
  answerKey: string;
  explanation: string;
}

export interface ExtractedWordResult {
  text: string;
  images: Record<string, string>;
  imageCount: number;
}

/**
 * Generates and downloads a ready-to-fill Microsoft Word (.docx) template for manual questions
 * using a clean 1-table-per-question layout (TS, Kesukaran [Mudah/Sedang/Sukar], KJ, ABS, Soal, Opsi A-E).
 */
export async function downloadWordQuestionTemplate(
  optionCount: number = 5,
  subjectName: string = 'Mata Pelajaran',
  topicTitle: string = 'Ulangan Harian'
) {
  const numOpts = Math.min(5, Math.max(3, Number(optionCount) || 5));
  const letters = Array.from({ length: numOpts }, (_, i) => String.fromCharCode(65 + i));

  const tableBorder = {
    top: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
    bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
    left: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
    right: { style: BorderStyle.SINGLE, size: 6, color: '000000' }
  };

  const createTemplateCell = (
    text: string,
    widthPct: number,
    bgColor?: string,
    isBold: boolean = false
  ) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      shading: bgColor ? { fill: bgColor } : undefined,
      margins: { top: 70, bottom: 70, left: 120, right: 120 },
      borders: tableBorder,
      children: [
        new Paragraph({
          spacing: { before: 0, after: 0 },
          children: [
            new TextRun({
              text,
              bold: isBold,
              size: 22,
              font: 'Calibri',
              color: '000000'
            })
          ]
        })
      ]
    });

  const buildQuestionTable = (params: {
    number: number;
    ts: 'PG' | 'ESAI';
    difficulty: 'Mudah' | 'Sedang' | 'Sukar';
    kj: string;
    abs?: string;
    question: string;
    options?: string[];
  }) => {
    const rows: TableRow[] = [
      new TableRow({
        children: [
          createTemplateCell('TS', 16, 'FFF2CC'),
          createTemplateCell(params.ts, 84, 'FFF2CC')
        ]
      }),
      new TableRow({
        children: [
          createTemplateCell('Kesukaran', 16, 'FFF2CC'),
          createTemplateCell(params.difficulty, 84, 'FFF2CC')
        ]
      }),
      new TableRow({
        children: [
          createTemplateCell('KJ', 16, 'E2EFDA'),
          createTemplateCell(params.kj, 84, 'E2EFDA')
        ]
      }),
      new TableRow({
        children: [
          createTemplateCell('ABS', 16, 'E2EFDA'),
          createTemplateCell(params.abs || '', 84, 'E2EFDA')
        ]
      }),
      new TableRow({
        children: [
          createTemplateCell(`${params.number}.`, 16, 'E8F1FA'),
          createTemplateCell(params.question, 84, 'FFFFFF')
        ]
      })
    ];

    if (params.ts === 'PG') {
      const sampleOpts = params.options || [];
      letters.forEach((letter, idx) => {
        rows.push(
          new TableRow({
            children: [
              createTemplateCell(letter, 16, 'FFFFFF'),
              createTemplateCell(sampleOpts[idx] || `Pilihan jawaban ${letter}`, 84, 'FFFFFF')
            ]
          })
        );
      });
    }

    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows
    });
  };

  const sample1Options = [
    'System Development Life Cycle',
    'Software Development Life Cycle',
    'Software Data Life Cycle',
    'System Design Life Cycle',
    'Standard Development Life Cycle'
  ].slice(0, numOpts);

  const sample2Options = [
    'Analisis kebutuhan sistem secara menyeluruh',
    'Penghapusan data cadangan secara otomatis',
    'Penghentian layanan server jaringan lokal',
    'Pembuatan desain poster promosi sekolah',
    'Penggantian perangkat keras tanpa perencanaan'
  ].slice(0, numOpts);

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 900,
              right: 900,
              bottom: 900,
              left: 900
            }
          }
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: 'TEMPLATE IMPORT SOAL TABEL WORD - SMAN 21 GARUT',
                bold: true,
                size: 26,
                font: 'Calibri',
                color: '1E3A8A'
              })
            ]
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            border: {
              bottom: { color: '334155', space: 6, style: BorderStyle.SINGLE, size: 10 }
            },
            children: [
              new TextRun({
                text: `Mata Pelajaran: ${subjectName || 'Umum'}  |  Topik: ${topicTitle || 'Evaluasi'}  |  Format PG: ${numOpts} Pilihan (${letters.join(' - ')})`,
                size: 20,
                italics: true,
                color: '475569',
                font: 'Calibri'
              })
            ]
          }),

          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            spacing: { before: 80, after: 80 },
            children: [
              new TextRun({
                text: 'PETUNJUK PENGISIAN TEMPLATE (1 TABEL = 1 SOAL):',
                bold: true,
                size: 21,
                color: '1E3A8A',
                font: 'Calibri'
              })
            ]
          }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: '• Setiap 1 tabel mewakili 1 butir soal. Untuk menambah soal baru, salin (Copy) dan tempel (Paste) salah satu blok tabel di bawah dengan jarak minimal 1 baris kosong.',
                size: 19,
                font: 'Calibri'
              })
            ]
          }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: '• Baris TS: Isi dengan PG (Pilihan Ganda) atau ESAI (Soal Uraian).',
                size: 19,
                font: 'Calibri'
              })
            ]
          }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: '• Baris Kesukaran: Isi dengan Mudah, Sedang, atau Sukar.',
                size: 19,
                font: 'Calibri'
              })
            ]
          }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: `• Baris KJ: Isi huruf kunci (${letters.join('/')}) untuk PG, atau uraian kunci jawaban untuk Esai.`,
                size: 19,
                font: 'Calibri'
              })
            ]
          }),
          new Paragraph({
            spacing: { after: 180 },
            children: [
              new TextRun({
                text: '• Baris ABS: Boleh dikosongkan, atau diisi angka bobot poin / keterangan pembahasan singkat (opsional).',
                size: 19,
                font: 'Calibri'
              })
            ]
          }),

          new Paragraph({
            spacing: { before: 60, after: 160 },
            children: [
              new TextRun({
                text: '--- MULAI SOAL ---',
                bold: true,
                size: 21,
                color: '0F172A',
                font: 'Calibri'
              })
            ]
          }),

          // Contoh Soal 1 (PG - Mudah)
          buildQuestionTable({
            number: 1,
            ts: 'PG',
            difficulty: 'Mudah',
            kj: letters.includes('B') ? 'B' : 'A',
            abs: '',
            question: 'Apa kepanjangan dari SDLC dalam konteks Informatika?',
            options: sample1Options
          }),

          new Paragraph({ spacing: { before: 120, after: 120 } }),

          // Contoh Soal 2 (PG - Sedang)
          buildQuestionTable({
            number: 2,
            ts: 'PG',
            difficulty: 'Sedang',
            kj: 'A',
            abs: '',
            question: 'Tahapan awal yang paling krusial sebelum merancang arsitektur aplikasi sekolah adalah...',
            options: sample2Options
          }),

          new Paragraph({ spacing: { before: 120, after: 120 } }),

          // Contoh Soal 3 (Esai - Sukar)
          buildQuestionTable({
            number: 3,
            ts: 'ESAI',
            difficulty: 'Sukar',
            kj: 'Siswa menjelaskan konsep utama materi pembelajaran dengan tepat serta memberikan minimal 2 contoh penerapannya di kehidupan sehari-hari.',
            abs: '',
            question: 'Jelaskan konsep utama materi pembelajaran yang telah dipelajari beserta contoh penerapannya!'
          })
        ]
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  const safeSubject = (subjectName || 'Mapel').replace(/[^a-zA-Z0-9_-]/g, '_');
  saveAs(blob, `Template_Soal_Tabel_${safeSubject}_${numOpts}Opsi.docx`);
}

function getMimeTypeFromPath(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'tif' || ext === 'tiff') return 'image/tiff';
  return '';
}

function uint8ArrayToDataUrl(bytes: Uint8Array, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy], { type: mimeType });
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca data gambar'));
    reader.readAsDataURL(blob);
  });
}

async function optimizeRasterDataUrl(dataUrl: string, mimeType: string, byteLength: number): Promise<string> {
  if (!dataUrl || mimeType === 'image/svg+xml' || mimeType === 'image/gif') {
    return dataUrl;
  }

  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 960;
      const needsResize = img.width > maxDim || img.height > maxDim || byteLength > 180_000;
      if (!needsResize) {
        resolve(dataUrl);
        return;
      }

      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      if (mimeType === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const pngOut = canvas.toDataURL('image/png');
      if (pngOut.length > 420_000) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      } else {
        resolve(pngOut);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Optimizes a manually uploaded image File into a lightweight browser/Supabase-safe Data URL.
 */
export async function optimizeImageFileToDataUrl(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const mime = file.type || getMimeTypeFromPath(file.name) || 'image/png';
  const rawDataUrl = await uint8ArrayToDataUrl(bytes, mime);
  return optimizeRasterDataUrl(rawDataUrl, mime, bytes.length);
}

/**
 * Extracts structured text lines (with `[[GAMBAR:img_N]]` tokens for embedded images)
 * and a map of `{ img_N: dataUrl }` from a .docx, .doc, or .txt file.
 */
export async function extractWordFileWithImages(file: File): Promise<ExtractedWordResult> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Check if file is a ZIP archive (.docx starts with PK\x03\x04)
  if (bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    const entries = await extractDocxRelevantEntries(buffer);
    const docBytes = entries['word/document.xml'];
    if (docBytes) {
      const xmlText = new TextDecoder('utf-8').decode(docBytes);
      const relsBytes = entries['word/_rels/document.xml.rels'];
      const relsXml = relsBytes ? new TextDecoder('utf-8').decode(relsBytes) : '';
      const { relIdToToken, images } = await buildRelIdToImageMap(relsXml, entries);
      const text = parseWordXmlToPlainText(xmlText, relIdToToken);
      return {
        text,
        images,
        imageCount: Object.keys(images).length
      };
    }
  }

  // Fallback for .doc (HTML/RTF/Plain text) or .txt
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const rawText = decoder.decode(buffer);

  // If HTML-based .doc file
  if (rawText.includes('<html') || rawText.includes('<body') || rawText.includes('<table') || rawText.includes('<p')) {
    const parser = new DOMParser();
    const htmlDoc = parser.parseFromString(rawText, 'text/html');
    const lines: string[] = [];
    const images: Record<string, string> = {};
    let imgCounter = 0;

    const registerHtmlImage = (src: string): string => {
      const trimmed = src.trim();
      if (!trimmed || (!trimmed.startsWith('data:image/') && !trimmed.startsWith('http'))) {
        return '';
      }
      const existing = Object.entries(images).find(([, val]) => val === trimmed);
      if (existing) return existing[0];
      imgCounter += 1;
      const tokenId = `img_${imgCounter}`;
      images[tokenId] = trimmed;
      return tokenId;
    };

    const extractInlineHtmlWithImages = (root: Node): string => {
      let acc = '';
      const walk = (n: Node) => {
        if (n.nodeType === Node.TEXT_NODE) {
          acc += n.textContent || '';
          return;
        }
        if (n.nodeType !== Node.ELEMENT_NODE) return;
        const el = n as Element;
        const tName = el.tagName.toUpperCase();
        if (tName === 'BR') {
          acc += ' ';
          return;
        }
        if (tName === 'IMG') {
          const src = el.getAttribute('src') || '';
          const tokenId = registerHtmlImage(src);
          if (tokenId) acc += ` [[GAMBAR:${tokenId}]] `;
          return;
        }
        for (let i = 0; i < el.childNodes.length; i++) {
          walk(el.childNodes[i]);
        }
      };
      walk(root);
      return acc.replace(/\s+/g, ' ').trim();
    };

    const extractHtmlNode = (node: Node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      const tag = el.tagName.toUpperCase();

      if (tag === 'TABLE') {
        const rows = Array.from(el.querySelectorAll('tr')).filter(tr => tr.closest('table') === el);
        rows.forEach(tr => {
          const cells = Array.from(tr.children)
            .filter(c => c.tagName === 'TD' || c.tagName === 'TH')
            .map(c => extractInlineHtmlWithImages(c));
          if (cells.length >= 2) {
            const col1 = cells[0];
            const col2 = cells.slice(1).filter(Boolean).join(' ').trim();
            if (col1 || col2) {
              lines.push(`${col1} | ${col2}`);
            }
          } else if (cells.length === 1 && cells[0]) {
            lines.push(cells[0]);
          }
        });
        lines.push('');
        return;
      }

      if (tag === 'IMG') {
        const tokenId = registerHtmlImage(el.getAttribute('src') || '');
        if (tokenId) lines.push(`[[GAMBAR:${tokenId}]]`);
        return;
      }

      if (tag === 'P' || tag === 'LI' || /^H[1-6]$/.test(tag) || tag === 'BLOCKQUOTE') {
        if (el.querySelector('table')) {
          Array.from(el.childNodes).forEach(extractHtmlNode);
        } else {
          const t = extractInlineHtmlWithImages(el);
          if (t) lines.push(t);
        }
        return;
      }

      if (tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE' || tag === 'BODY') {
        const hasChildBlocks = el.querySelector('table, p, li, div, h1, h2, h3, h4, h5, h6');
        if (hasChildBlocks) {
          Array.from(el.childNodes).forEach(extractHtmlNode);
        } else {
          const t = extractInlineHtmlWithImages(el);
          if (t) lines.push(t);
        }
        return;
      }

      Array.from(el.childNodes).forEach(extractHtmlNode);
    };

    if (htmlDoc.body) {
      extractHtmlNode(htmlDoc.body);
    }

    const cleaned = lines.join('\n').trim();
    if (cleaned) {
      return {
        text: cleaned,
        images,
        imageCount: Object.keys(images).length
      };
    }
  }

  return { text: rawText, images: {}, imageCount: 0 };
}

/**
 * Extracts structured text lines (including Word tables formatted as `col1 | col2`)
 * from a .docx (ZIP containing word/document.xml) or .doc/.txt file.
 */
export async function extractTextFromWordFile(file: File): Promise<string> {
  const res = await extractWordFileWithImages(file);
  return res.text;
}

async function decompressZipEntry(
  compressedData: Uint8Array,
  compressionMethod: number
): Promise<Uint8Array | null> {
  if (compressionMethod === 0) {
    return compressedData;
  }
  if (compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(compressedData.length);
    copy.set(compressedData);
    writer.write(copy);
    writer.close();
    const decompressedBuffer = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(decompressedBuffer);
  }
  return null;
}

/**
 * Reads Central Directory of a .docx ZIP archive to extract document.xml, rels, and word/media/* images reliably.
 */
async function extractDocxRelevantEntries(buffer: ArrayBuffer): Promise<Record<string, Uint8Array>> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const results: Record<string, Uint8Array> = {};

  let cdOffset = -1;
  let totalEntries = 0;
  const minScan = Math.max(0, bytes.length - 65558);

  for (let i = bytes.length - 22; i >= minScan; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      cdOffset = view.getUint32(i + 16, true);
      totalEntries = view.getUint16(i + 10, true);
      break;
    }
  }

  if (cdOffset >= 0 && totalEntries > 0) {
    let ptr = cdOffset;
    for (let e = 0; e < totalEntries && ptr + 46 <= bytes.length; e++) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const compressionMethod = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localHeaderOffset = view.getUint32(ptr + 42, true);
      const name = new TextDecoder('utf-8').decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      const lowerName = name.toLowerCase();

      const isNeeded =
        lowerName === 'word/document.xml' ||
        lowerName === 'word/_rels/document.xml.rels' ||
        lowerName.startsWith('word/media/');

      if (isNeeded && localHeaderOffset + 30 <= bytes.length) {
        const localNameLen = view.getUint16(localHeaderOffset + 26, true);
        const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        if (dataStart + compSize <= bytes.length) {
          try {
            const compressedData = bytes.subarray(dataStart, dataStart + compSize);
            const decompressed = await decompressZipEntry(compressedData, compressionMethod);
            if (decompressed) {
              results[lowerName] = decompressed;
            }
          } catch {
            // Skip corrupted individual media entry without failing entire import
          }
        }
      }

      ptr += 46 + nameLen + extraLen + commentLen;
    }
  }

  return results;
}

async function buildRelIdToImageMap(
  relsXml: string,
  entries: Record<string, Uint8Array>
): Promise<{ relIdToToken: Record<string, string>; images: Record<string, string> }> {
  const relIdToToken: Record<string, string> = {};
  const images: Record<string, string> = {};
  const pathToToken: Record<string, string> = {};
  if (!relsXml) return { relIdToToken, images };

  const parser = new DOMParser();
  const relsDoc = parser.parseFromString(relsXml, 'application/xml');
  const relNodes = Array.from(relsDoc.getElementsByTagName('Relationship'));
  let imgCounter = 0;

  for (const rel of relNodes) {
    const id = rel.getAttribute('Id') || '';
    const target = rel.getAttribute('Target') || '';
    const type = (rel.getAttribute('Type') || '').toLowerCase();
    const targetMode = (rel.getAttribute('TargetMode') || '').toLowerCase();
    if (!id || !target) continue;

    if (targetMode === 'external' && /^https?:\/\//i.test(target) && type.includes('image')) {
      imgCounter += 1;
      const token = `img_${imgCounter}`;
      images[token] = target;
      relIdToToken[id] = token;
      continue;
    }

    const normalizedPath = `word/${target.replace(/^\/?(?:word\/)?(?:\.\/)+/i, '').replace(/^\/?(?:word\/)?/i, '')}`.toLowerCase();
    const mediaBytes = entries[normalizedPath];
    if (!mediaBytes) continue;

    const mime = getMimeTypeFromPath(normalizedPath);
    if (!mime) continue;

    if (pathToToken[normalizedPath]) {
      relIdToToken[id] = pathToToken[normalizedPath];
      continue;
    }

    try {
      const rawDataUrl = await uint8ArrayToDataUrl(mediaBytes, mime);
      const optimized = await optimizeRasterDataUrl(rawDataUrl, mime, mediaBytes.length);
      if (optimized) {
        imgCounter += 1;
        const token = `img_${imgCounter}`;
        images[token] = optimized;
        pathToToken[normalizedPath] = token;
        relIdToToken[id] = token;
      }
    } catch {
      // Ignore unreadable media entry
    }
  }

  return { relIdToToken, images };
}

function getLocalTagName(el: Element): string {
  return el.localName || (el.nodeName ? el.nodeName.split(':').pop() || '' : '');
}

function getRelationshipAttrId(el: Element): string {
  const direct =
    el.getAttribute('r:embed') ||
    el.getAttribute('r:id') ||
    el.getAttribute('o:relid') ||
    el.getAttribute('r:link');
  if (direct) return direct;
  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i];
    const lName = (attr.localName || attr.name.split(':').pop() || '').toLowerCase();
    if (lName === 'embed' || lName === 'id' || lName === 'relid' || lName === 'link') {
      if (attr.value) return attr.value;
    }
  }
  return '';
}

function extractParagraphTextFromXml(
  pElement: Element,
  relIdToToken: Record<string, string> = {}
): string {
  const walkNode = (node: Node): string => {
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as Element;
    const local = getLocalTagName(el);

    if (local === 't') {
      return el.textContent || '';
    }
    if (local === 'tab') {
      return ' ';
    }
    if (local === 'br' || local === 'cr') {
      return '\n';
    }
    if (local === 'del' || local === 'instrText' || local === 'tbl') {
      return '';
    }
    if (local === 'blip' || local === 'imagedata' || local === 'svgBlip') {
      const rId = getRelationshipAttrId(el);
      const token = rId ? relIdToToken[rId] : '';
      return token ? ` [[GAMBAR:${token}]] ` : '';
    }
    if (local === 'AlternateContent') {
      const children = Array.from(el.childNodes).filter(n => n.nodeType === Node.ELEMENT_NODE) as Element[];
      const choice = children.find(c => getLocalTagName(c) === 'Choice');
      if (choice) {
        const choiceOut = Array.from(choice.childNodes).map(walkNode).join('');
        if (choiceOut.trim()) return choiceOut;
      }
      const fallback = children.find(c => getLocalTagName(c) === 'Fallback');
      if (fallback) {
        return Array.from(fallback.childNodes).map(walkNode).join('');
      }
    }

    let acc = '';
    for (let i = 0; i < el.childNodes.length; i++) {
      acc += walkNode(el.childNodes[i]);
    }
    return acc;
  };

  let out = '';
  for (let i = 0; i < pElement.childNodes.length; i++) {
    out += walkNode(pElement.childNodes[i]);
  }
  return out;
}

function extractCellParagraphLines(
  tcElement: Element,
  relIdToToken: Record<string, string> = {}
): string[] {
  const cellLines: string[] = [];
  const collectParagraphs = (node: Node) => {
    for (let i = 0; i < node.childNodes.length; i++) {
      const child = node.childNodes[i];
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const local = getLocalTagName(el);
      if (local === 'p') {
        const raw = extractParagraphTextFromXml(el, relIdToToken);
        raw.split(/\r?\n/).forEach(part => {
          const trimmed = part.trim();
          if (trimmed) cellLines.push(trimmed);
        });
      } else if (local !== 'tbl') {
        collectParagraphs(el);
      }
    }
  };
  collectParagraphs(tcElement);
  return cellLines;
}

function parseWordXmlToPlainText(
  xmlString: string,
  relIdToToken: Record<string, string> = {}
): string {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlString, 'application/xml');
  const lines: string[] = [];

  const body = xmlDoc.getElementsByTagName('w:body')[0] || xmlDoc.documentElement;
  if (!body) return '';

  const walkBody = (container: Node) => {
    for (let i = 0; i < container.childNodes.length; i++) {
      const child = container.childNodes[i];
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const local = getLocalTagName(el);

      if (local === 'p') {
        const text = extractParagraphTextFromXml(el, relIdToToken);
        text.split(/\r?\n/).forEach(part => {
          const trimmed = part.trim();
          if (trimmed) lines.push(trimmed);
        });
      } else if (local === 'tbl') {
        const rows = Array.from(el.childNodes).filter(
          n => n.nodeType === Node.ELEMENT_NODE && getLocalTagName(n as Element) === 'tr'
        ) as Element[];

        for (const row of rows) {
          const cells = Array.from(row.childNodes).filter(
            n => n.nodeType === Node.ELEMENT_NODE && getLocalTagName(n as Element) === 'tc'
          ) as Element[];

          if (cells.length >= 2) {
            const col1 = extractCellParagraphLines(cells[0], relIdToToken)
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim();
            const col2Parts: string[] = [];
            for (let c = 1; c < cells.length; c++) {
              col2Parts.push(...extractCellParagraphLines(cells[c], relIdToToken));
            }
            const firstLine = col2Parts[0] || '';
            if (col1 || firstLine) {
              lines.push(`${col1} | ${firstLine}`);
            }
            for (let k = 1; k < col2Parts.length; k++) {
              if (col2Parts[k]) lines.push(col2Parts[k]);
            }
          } else if (cells.length === 1) {
            const singleLines = extractCellParagraphLines(cells[0], relIdToToken);
            singleLines.forEach(l => lines.push(l));
          }
        }
        lines.push('');
      } else if (local === 'sdt' || local === 'sdtContent') {
        walkBody(el);
      }
    }
  };

  walkBody(body);
  return lines.join('\n').trim();
}

function parseDifficultyWord(raw: string): 'mudah' | 'sedang' | 'sukar' | undefined {
  const lower = raw.toLowerCase().trim();
  if (!lower) return undefined;
  if (/\b(mudah|easy|rendah|c1|c2)\b/i.test(lower)) return 'mudah';
  if (/\b(sedang|medium|menengah|c3)\b/i.test(lower)) return 'sedang';
  if (/\b(sukar|sulit|hard|tinggi|hots|c4|c5|c6)\b/i.test(lower)) return 'sukar';
  return undefined;
}

function isKnownTableLabel(col1: string): boolean {
  const normalized = col1.replace(/[:.]+$/, '').trim().toUpperCase();
  if (!normalized) return false;
  if (
    [
      'TS',
      'TIPE',
      'TIPE SOAL',
      'JENIS',
      'JENIS SOAL',
      'KD',
      'KESUKARAN',
      'TINGKAT',
      'TINGKAT KESUKARAN',
      'KESULITAN',
      'LEVEL',
      'BOBOT',
      'KJ',
      'KUNCI',
      'KUNCI JAWABAN',
      'JAWABAN',
      'ANSWER',
      'ABS',
      'POIN',
      'SKOR',
      'NILAI',
      'PEMBAHASAN',
      'PENJELASAN',
      'CATATAN',
      'MUDAH',
      'SEDANG',
      'SUKAR',
      'SULIT'
    ].includes(normalized)
  ) {
    return true;
  }
  if (/^(?:SOAL\s*)?\d+$/.test(normalized)) return true;
  if (/^\*?\s*[A-E]$/.test(normalized)) return true;
  return false;
}

function extractImageTokensAndCleanText(
  raw: string,
  imageMap: Record<string, string>
): { cleanText: string; images: string[]; hasTokens: boolean } {
  const tokenRegex = /\[\[(?:GAMBAR|IMG):([a-zA-Z0-9_-]+)\]\]/gi;
  const images: string[] = [];
  let hasTokens = false;

  const cleanText = String(raw || '')
    .replace(tokenRegex, (_match, tokenId: string) => {
      hasTokens = true;
      const resolved = imageMap[tokenId] || imageMap[tokenId.toLowerCase()] || '';
      if (resolved) {
        images.push(resolved);
      }
      return '';
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, images, hasTokens };
}

/**
 * Parses extracted Word text (supports both 1-table-per-question format and plain numbered text format,
 * including `[[GAMBAR:img_N]]` image tokens) into structured Pilihan Ganda (PG) and Esai questions.
 */
export function parseQuestionsFromText(
  rawText: string,
  defaultOptionCount: number = 5,
  imageMap: Record<string, string> = {}
): ImportedQuestion[] {
  if (!rawText || !rawText.trim()) return [];

  // If text contains "--- MULAI SOAL ---", only parse after that marker
  let workingText = rawText;
  const startMarkerIdx = workingText.indexOf('--- MULAI SOAL ---');
  if (startMarkerIdx !== -1) {
    workingText = workingText.slice(startMarkerIdx + '--- MULAI SOAL ---'.length);
  }

  const lines = workingText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  type DraftQuestion = {
    questionLines: string[];
    options: Record<string, string>;
    answer: string;
    explanation: string;
    forcedEssay: boolean;
    forcedPg: boolean;
    difficulty?: 'mudah' | 'sedang' | 'sukar';
    points?: number;
    lastField: 'question' | 'answer' | 'explanation' | 'option' | null;
    lastOptionLetter: string;
  };

  const createEmptyDraft = (): DraftQuestion => ({
    questionLines: [],
    options: {},
    answer: '',
    explanation: '',
    forcedEssay: false,
    forcedPg: false,
    lastField: null,
    lastOptionLetter: ''
  });

  const hasPopulatedContent = (draft: DraftQuestion | null): boolean =>
    Boolean(draft && (draft.questionLines.length > 0 || Object.keys(draft.options).length > 0));

  const questions: ImportedQuestion[] = [];
  let current: DraftQuestion | null = null;

  const flushCurrent = () => {
    if (!current || current.questionLines.length === 0) return;
    let qTextRaw = current.questionLines.join('\n').trim();
    const isEssayTag = /\[(ESAI|ESSAY|URAIAN)\]/i.test(qTextRaw);
    if (isEssayTag) {
      qTextRaw = qTextRaw.replace(/\[(ESAI|ESSAY|URAIAN)\]\s*/gi, '').trim();
    }

    let parsedDifficulty: 'mudah' | 'sedang' | 'sukar' = current.difficulty || 'sedang';
    let parsedPoints: number | undefined = current.points;
    const diffMatch = qTextRaw.match(/\[(MUDAH|SEDANG|SUKAR|SULIT)(?:\s*[|:]\s*(\d+))?\]/i);
    if (diffMatch) {
      const rawLevel = diffMatch[1].toLowerCase();
      parsedDifficulty = rawLevel === 'mudah' ? 'mudah' : rawLevel === 'sedang' ? 'sedang' : 'sukar';
      if (diffMatch[2]) {
        const pts = parseInt(diffMatch[2], 10);
        if (pts > 0) parsedPoints = pts;
      }
      qTextRaw = qTextRaw.replace(diffMatch[0], '').trim();
    }

    const qExtracted = extractImageTokensAndCleanText(qTextRaw, imageMap);
    const qText = qExtracted.cleanText;
    const qImages = qExtracted.images;
    if (!qText && qImages.length === 0) return;

    const defaultPtsByDiff = parsedDifficulty === 'mudah' ? 10 : parsedDifficulty === 'sukar' ? 30 : 20;
    const finalPoints = parsedPoints && parsedPoints > 0 ? parsedPoints : defaultPtsByDiff;

    const parsedOptionsMap: Record<string, { text: string; image: string }> = {};
    for (const k of Object.keys(current.options).sort()) {
      const optExt = extractImageTokensAndCleanText(current.options[k], imageMap);
      parsedOptionsMap[k] = {
        text: optExt.cleanText,
        image: optExt.images[0] || ''
      };
    }

    const nonEmptyOptKeys = Object.keys(parsedOptionsMap)
      .sort()
      .filter(k => parsedOptionsMap[k].text !== '' || parsedOptionsMap[k].image !== '');
    const isEssay = current.forcedEssay || isEssayTag || (!current.forcedPg && nonEmptyOptKeys.length < 2);
    const hasOptions = !isEssay && nonEmptyOptKeys.length >= 2;

    if (hasOptions) {
      const maxRequested = Math.min(5, Math.max(3, defaultOptionCount));
      const targetCount = Math.min(5, Math.max(nonEmptyOptKeys.length, Math.min(maxRequested, nonEmptyOptKeys.length)));
      const finalOptions: string[] = [];
      const finalOptionImages: string[] = [];
      for (let i = 0; i < targetCount; i++) {
        const letter = String.fromCharCode(65 + i);
        const item =
          parsedOptionsMap[letter] && (parsedOptionsMap[letter].text !== '' || parsedOptionsMap[letter].image !== '')
            ? parsedOptionsMap[letter]
            : i < nonEmptyOptKeys.length
            ? parsedOptionsMap[nonEmptyOptKeys[i]]
            : { text: '', image: '' };
        finalOptions.push(item.text);
        finalOptionImages.push(item.image);
      }

      const cleanedAnswerRaw = (current.answer || '')
        .replace(/^(?:kunci(?:\s*jawaban)?|jawaban)\s*[:=-]?\s*/i, '')
        .trim()
        .toUpperCase();
      const firstLetter = cleanedAnswerRaw.charAt(0);
      const validAns = /^[A-E]$/.test(firstLetter) ? firstLetter : 'A';

      questions.push({
        type: 'pg',
        difficulty: parsedDifficulty,
        points: finalPoints,
        question: qText,
        ...(qImages[0] ? { questionImage: qImages[0] } : {}),
        ...(qImages.length > 1 ? { questionImages: qImages } : {}),
        options: finalOptions,
        ...(finalOptionImages.some(Boolean) ? { optionImages: finalOptionImages } : {}),
        answer: validAns,
        answerKey: validAns,
        explanation: current.explanation || ''
      });
    } else {
      questions.push({
        type: 'essay',
        difficulty: parsedDifficulty,
        points: finalPoints,
        question: qText,
        ...(qImages[0] ? { questionImage: qImages[0] } : {}),
        ...(qImages.length > 1 ? { questionImages: qImages } : {}),
        options: [],
        answer: current.answer || '',
        answerKey: current.answer || '',
        explanation: current.explanation || ''
      });
    }
    current = null;
  };

  for (const line of lines) {
    // Skip template header/instruction lines if marker wasn't used
    if (
      /^TEMPLATE IMPORT SOAL/i.test(line) ||
      /^PETUNJUK (?:PENULISAN|PENGISIAN)/i.test(line) ||
      /^Mata Pelajaran:/i.test(line) ||
      /^•\s*(?:Setiap|Baris)\s/i.test(line)
    ) {
      continue;
    }

    // 1. Check 2-column Table Row (`col1 | col2` or pasted `col1\tcol2`)
    let tablePair: [string, string] | null = null;
    if (line.includes('\t')) {
      const tabIdx = line.indexOf('\t');
      tablePair = [line.slice(0, tabIdx).trim(), line.slice(tabIdx + 1).trim()];
    } else if (line.includes('|')) {
      const pipeIdx = line.indexOf('|');
      const leftPart = line.slice(0, pipeIdx).trim();
      if (isKnownTableLabel(leftPart)) {
        tablePair = [leftPart, line.slice(pipeIdx + 1).trim()];
      }
    }

    if (tablePair) {
      const [col1, col2] = tablePair;
      const key = col1.replace(/[:.]+$/, '').trim().toUpperCase();
      const val = col2.trim();

      if (key === 'TS' || key === 'TIPE' || key === 'TIPE SOAL' || key === 'JENIS' || key === 'JENIS SOAL') {
        if (hasPopulatedContent(current)) {
          flushCurrent();
        }
        if (!current) current = createEmptyDraft();
        const vUp = val.toUpperCase();
        if (/(ESAI|ESSAY|URAIAN|ISIAN)/.test(vUp)) {
          current.forcedEssay = true;
          current.forcedPg = false;
        } else if (/(PG|PILIHAN GANDA|MULTIPLE CHOICE|\bMC\b)/.test(vUp)) {
          current.forcedPg = true;
          current.forcedEssay = false;
        }
        current.lastField = null;
        continue;
      }

      if (
        key === 'KESUKARAN' ||
        key === 'TINGKAT' ||
        key === 'TINGKAT KESUKARAN' ||
        key === 'KESULITAN' ||
        key === 'LEVEL' ||
        key === 'BOBOT' ||
        key === 'KD'
      ) {
        if (hasPopulatedContent(current)) {
          flushCurrent();
        }
        if (!current) current = createEmptyDraft();
        const diff = parseDifficultyWord(val);
        if (diff) {
          current.difficulty = diff;
        }
        const ptsMatch = val.match(/(?:mudah|sedang|sukar|sulit|easy|medium|hard)\s*(?:[|:/()-]\s*(\d+))?/i);
        if (ptsMatch && ptsMatch[1]) {
          const pts = parseInt(ptsMatch[1], 10);
          if (pts > 0) current.points = pts;
        }
        current.lastField = null;
        continue;
      }

      if (key === 'MUDAH' || key === 'SEDANG' || key === 'SUKAR' || key === 'SULIT') {
        if (hasPopulatedContent(current)) {
          flushCurrent();
        }
        if (!current) current = createEmptyDraft();
        current.difficulty = key === 'MUDAH' ? 'mudah' : key === 'SEDANG' ? 'sedang' : 'sukar';
        if (/^\d+$/.test(val)) {
          const pts = parseInt(val, 10);
          if (pts > 0) current.points = pts;
        }
        current.lastField = null;
        continue;
      }

      if (key === 'KJ' || key === 'KUNCI' || key === 'KUNCI JAWABAN' || key === 'JAWABAN' || key === 'ANSWER') {
        if (!current) current = createEmptyDraft();
        current.answer = val;
        current.lastField = 'answer';
        continue;
      }

      if (
        key === 'ABS' ||
        key === 'POIN' ||
        key === 'SKOR' ||
        key === 'NILAI' ||
        key === 'PEMBAHASAN' ||
        key === 'PENJELASAN' ||
        key === 'CATATAN'
      ) {
        if (!current) current = createEmptyDraft();
        if (val && val !== '-') {
          if (key === 'POIN' || key === 'SKOR' || key === 'NILAI') {
            const pts = parseInt(val.replace(/[^\d]/g, ''), 10);
            if (pts > 0) current.points = pts;
          } else if (key === 'ABS' && /^(\d+)\s*(?:poin|pts|skor)?$/i.test(val)) {
            const pts = parseInt(val.match(/\d+/)![0], 10);
            if (pts > 0) current.points = pts;
          } else {
            current.explanation = val;
            current.lastField = 'explanation';
            continue;
          }
        }
        current.lastField = null;
        continue;
      }

      if (/^(?:SOAL\s*)?\d+$/i.test(key)) {
        if (hasPopulatedContent(current)) {
          flushCurrent();
        }
        if (!current) current = createEmptyDraft();
        if (val) {
          current.questionLines.push(val);
          if (/\[(ESAI|ESSAY|URAIAN)\]/i.test(val)) {
            current.forcedEssay = true;
          }
        }
        current.lastField = 'question';
        continue;
      }

      const tblOptMatch = col1.match(/^\s*(\*)?\s*([A-Ea-e])\s*[.):-]?\s*$/);
      if (tblOptMatch) {
        if (!current) current = createEmptyDraft();
        const isStarred = Boolean(tblOptMatch[1]);
        const letter = tblOptMatch[2].toUpperCase();
        current.options[letter] = val;
        if (isStarred) {
          current.answer = letter;
        }
        current.lastField = 'option';
        current.lastOptionLetter = letter;
        continue;
      }
    }

    // 2. Legacy / plain-text Word format support
    const keyMatch = line.match(/^(?:kunci(?:\s*jawaban)?|jawaban|answer|kj)\s*[:=]\s*(.+)$/i);
    if (keyMatch && current) {
      current.answer = keyMatch[1].trim();
      current.lastField = 'answer';
      continue;
    }

    const tingkatMatch = line.match(/^(?:tingkat(?:\s*kesukaran)?|kesukaran|level|kd)\s*[:=]\s*(mudah|sedang|sukar|sulit)$/i);
    if (tingkatMatch && current) {
      const lv = tingkatMatch[1].toLowerCase();
      current.difficulty = lv === 'mudah' ? 'mudah' : lv === 'sedang' ? 'sedang' : 'sukar';
      current.lastField = null;
      continue;
    }

    const poinMatch = line.match(/^(?:poin|skor|nilai)\s*[:=]\s*(\d+)$/i);
    if (poinMatch && current) {
      const pts = parseInt(poinMatch[1], 10);
      if (pts > 0) current.points = pts;
      current.lastField = null;
      continue;
    }

    const expMatch = line.match(/^(?:pembahasan|penjelasan)\s*[:=]\s*(.+)$/i);
    if (expMatch && current) {
      current.explanation = expMatch[1].trim();
      current.lastField = 'explanation';
      continue;
    }

    const optMatch = line.match(/^(\*)?\s*([A-Ea-e])\s*[.)]\s*(.+)$/);
    if (optMatch && current) {
      const isStarred = Boolean(optMatch[1]);
      const letter = optMatch[2].toUpperCase();
      const optText = optMatch[3].trim();
      current.options[letter] = optText;
      if (isStarred) {
        current.answer = letter;
      }
      current.lastField = 'option';
      current.lastOptionLetter = letter;
      continue;
    }

    const qMatch = line.match(/^(?:soal\s*)?(\d+)\s*[.):-]\s*(.+)$/i);
    if (qMatch) {
      if (hasPopulatedContent(current)) {
        flushCurrent();
      }
      if (!current) current = createEmptyDraft();
      const qBody = qMatch[2].trim();
      current.questionLines.push(qBody);
      if (/\[(ESAI|ESSAY|URAIAN)\]/i.test(qBody)) {
        current.forcedEssay = true;
      }
      current.lastField = 'question';
      continue;
    }

    // Continuation line for multi-line question, option, answer, or explanation
    if (current) {
      if (current.lastField === 'question' && Object.keys(current.options).length === 0) {
        current.questionLines.push(line);
      } else if (current.lastField === 'answer' && current.forcedEssay) {
        current.answer = current.answer ? `${current.answer}\n${line}` : line;
      } else if (current.lastField === 'explanation') {
        current.explanation = current.explanation ? `${current.explanation} ${line}` : line;
      } else if (current.lastField === 'option' && current.lastOptionLetter) {
        const prev = current.options[current.lastOptionLetter] || '';
        current.options[current.lastOptionLetter] = prev ? `${prev} ${line}` : line;
      }
    }
  }

  flushCurrent();
  return questions;
}

async function createDocxImageParagraph(dataUrl: string, maxWidthPx: number = 360, leftIndent: number = 0): Promise<Paragraph | null> {
  try {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
    const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) return null;

    const rawFmt = match[1].toLowerCase();
    const type: 'png' | 'jpg' | 'gif' | 'bmp' =
      rawFmt === 'jpeg' || rawFmt === 'jpg'
        ? 'jpg'
        : rawFmt === 'gif'
        ? 'gif'
        : rawFmt === 'bmp'
        ? 'bmp'
        : 'png';

    const dims = await new Promise<{ width: number; height: number }>(resolve => {
      const img = new Image();
      img.onload = () => resolve({ width: img.width || maxWidthPx, height: img.height || 180 });
      img.onerror = () => resolve({ width: maxWidthPx, height: 180 });
      img.src = dataUrl;
    });

    const scale = Math.min(1, maxWidthPx / Math.max(1, dims.width));
    const width = Math.max(40, Math.round(dims.width * scale));
    const height = Math.max(30, Math.round(dims.height * scale));

    const binaryStr = atob(match[2]);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    return new Paragraph({
      indent: leftIndent > 0 ? { left: leftIndent } : undefined,
      spacing: { before: 40, after: 80 },
      children: [
        new ImageRun({
          data: bytes,
          transformation: { width, height },
          type
        })
      ]
    });
  } catch {
    return null;
  }
}

/**
 * Downloads a published task package as a complete Microsoft Word (.docx) document,
 * complete with Kop Surat SMAN 21 Garut, metadata (Mata Pelajaran, Kelas, KKM, Bentuk Soal),
 * petunjuk pengerjaan, naskah butir soal siswa, serta lampiran kunci jawaban guru.
 */
export async function downloadPublishedTaskAsWord(
  task: any,
  className?: string,
  kkmValue?: number,
  teacherName?: string
) {
  if (!task) return;

  const title = task.title || 'Naskah Soal';
  const subject = task.subject_name || 'Mata Pelajaran';
  const targetClass = className || (task.classes?.name ? `Kelas ${task.classes.name}` : 'Semua Kelas');
  const kkm = task.kkm !== undefined && task.kkm !== null ? task.kkm : (kkmValue || 75);
  const questions: any[] = Array.isArray(task.content) ? task.content : [];
  const typeText =
    task.type === 'pg'
      ? 'Pilihan Ganda (PG)'
      : task.type === 'essay'
      ? 'Esai / Uraian'
      : 'Campuran (Pilihan Ganda & Esai)';

  const tableBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
    left: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
    right: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }
  };

  const createCell = (text: string, isBold: boolean = false, widthPct: number = 50, bgColor?: string) => {
    return new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      shading: bgColor ? { fill: bgColor } : undefined,
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text,
              bold: isBold,
              size: 20,
              font: 'Calibri'
            })
          ],
          spacing: { before: 40, after: 40 }
        })
      ],
      borders: tableBorder
    });
  };

  const docChildren: any[] = [];

  // 1. KOP SURAT RESMI
  docChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: 'PEMERINTAH DAERAH PROVINSI JAWA BARAT',
          bold: true,
          size: 22,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: 'DINAS PENDIDIKAN - CABANG DINAS PENDIDIKAN WILAYAH XI',
          bold: true,
          size: 22,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: 'SMA NEGERI 21 GARUT',
          bold: true,
          size: 26,
          color: '1E3A8A',
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      border: {
        bottom: { color: '1E3A8A', space: 6, style: BorderStyle.DOUBLE, size: 18 }
      },
      children: [
        new TextRun({
          text: 'Alamat: Jl. Raya Talegong No. 21, Kec. Talegong, Kab. Garut, Jawa Barat 44167 • NPSN: 20209194',
          italics: true,
          size: 18,
          color: '475569',
          font: 'Calibri'
        })
      ]
    }),

    // 2. JUDUL NASKAH SOAL
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 60 },
      children: [
        new TextRun({
          text: 'NASKAH SOAL EVALUASI PEMBELAJARAN',
          bold: true,
          size: 24,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: title.toUpperCase(),
          bold: true,
          size: 22,
          color: '1E3A8A',
          font: 'Calibri'
        })
      ]
    })
  );

  // 3. TABEL INFORMASI / IDENTITAS SOAL
  docChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            createCell('Mata Pelajaran', true, 25, 'F1F5F9'),
            createCell(subject, false, 25),
            createCell('Kelas / Sasaran', true, 25, 'F1F5F9'),
            createCell(targetClass, false, 25)
          ]
        }),
        new TableRow({
          children: [
            createCell('Kriteria Ketuntasan (KKM)', true, 25, 'F1F5F9'),
            createCell(`${kkm} (Minimal Tuntas)`, true, 25),
            createCell('Bentuk Soal', true, 25, 'F1F5F9'),
            createCell(typeText, false, 25)
          ]
        }),
        new TableRow({
          children: [
            createCell('Jumlah Butir Soal', true, 25, 'F1F5F9'),
            createCell(`${questions.length} Butir Soal`, false, 25),
            createCell('Guru Pengampu', true, 25, 'F1F5F9'),
            createCell(teacherName || 'Guru Mata Pelajaran', false, 25)
          ]
        })
      ]
    }),
    new Paragraph({ spacing: { after: 140 } })
  );

  // 4. PETUNJUK PENGERJAAN
  docChildren.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_3,
      spacing: { before: 100, after: 60 },
      children: [
        new TextRun({
          text: 'PETUNJUK UMUM PENGERJAAN:',
          bold: true,
          size: 20,
          color: '1E3A8A',
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: '1. Berdoalah sebelum mulai mengerjakan naskah soal.',
          size: 20,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: '2. Tuliskan Nama Lengkap, Nomor Induk Siswa (NISN), dan Kelas pada lembar pengerjaan.',
          size: 20,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: '3. Periksa kelengkapan naskah dan bacalah setiap butir soal dengan cermat sebelum menjawab.',
          size: 20,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: '4. Untuk soal Pilihan Ganda, silang (X) atau pilih salah satu huruf (A, B, C, D, atau E) yang paling tepat.',
          size: 20,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: '5. Kerjakan terlebih dahulu butir soal yang Anda anggap mudah dengan jujur dan percaya diri.',
          size: 20,
          font: 'Calibri'
        })
      ]
    })
  );

  // 5. BUTIR-BUTIR SOAL SISWA
  docChildren.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 140, after: 100 },
      border: {
        bottom: { color: 'CCCCCC', space: 4, style: BorderStyle.SINGLE, size: 6 }
      },
      children: [
        new TextRun({
          text: 'DAFTAR PERTANYAAN SOAL',
          bold: true,
          size: 22,
          color: '1E3A8A',
          font: 'Calibri'
        })
      ]
    })
  );

  for (let idx = 0; idx < questions.length; idx++) {
    const q = questions[idx];
    const diffLabel =
      q.difficulty === 'mudah' ? 'Mudah' : q.difficulty === 'sukar' ? 'Sukar' : q.difficulty === 'sedang' ? 'Sedang' : '';
    const ptsLabel = Number(q.points) > 0 ? `${Number(q.points)} Poin` : '';
    const metaSuffix = [diffLabel, ptsLabel].filter(Boolean).join(' · ');

    // Soal Text
    docChildren.push(
      new Paragraph({
        spacing: { before: 120, after: 60 },
        children: [
          new TextRun({
            text: `${idx + 1}. `,
            bold: true,
            size: 22,
            font: 'Calibri'
          }),
          ...(metaSuffix
            ? [
                new TextRun({
                  text: `[${metaSuffix}] `,
                  bold: true,
                  size: 18,
                  color: '475569',
                  font: 'Calibri'
                })
              ]
            : []),
          new TextRun({
            text: q.question || '',
            size: 22,
            font: 'Calibri'
          })
        ]
      })
    );

    const qImgs: string[] = Array.isArray(q.questionImages) && q.questionImages.length > 0
      ? q.questionImages
      : q.questionImage
      ? [q.questionImage]
      : [];
    for (const imgSrc of qImgs) {
      const imgPara = await createDocxImageParagraph(imgSrc, 360, 200);
      if (imgPara) docChildren.push(imgPara);
    }

    // If PG, render options
    if (q.type === 'pg' && Array.isArray(q.options) && q.options.length > 0) {
      for (let oIdx = 0; oIdx < q.options.length; oIdx++) {
        const opt = q.options[oIdx];
        const letter = String.fromCharCode(65 + oIdx);
        const cleanOptText = String(opt || '').replace(/^[A-Ea-e][.)]\s*/, '').trim();
        const optImg = Array.isArray(q.optionImages) ? q.optionImages[oIdx] : '';

        docChildren.push(
          new Paragraph({
            indent: { left: 400 },
            spacing: { after: optImg ? 20 : 40 },
            children: [
              new TextRun({
                text: `${letter}. `,
                bold: true,
                size: 20,
                font: 'Calibri'
              }),
              new TextRun({
                text: cleanOptText,
                size: 20,
                font: 'Calibri'
              })
            ]
          })
        );

        if (optImg) {
          const optImgPara = await createDocxImageParagraph(optImg, 220, 620);
          if (optImgPara) docChildren.push(optImgPara);
        }
      }
    }

    // If Essay, render answer space lines
    if (q.type === 'essay') {
      docChildren.push(
        new Paragraph({
          indent: { left: 400 },
          spacing: { before: 60, after: 40 },
          children: [
            new TextRun({
              text: 'Lembar Jawaban Uraian:',
              italics: true,
              size: 18,
              color: '64748B',
              font: 'Calibri'
            })
          ]
        }),
        new Paragraph({
          indent: { left: 400 },
          spacing: { after: 30 },
          children: [
            new TextRun({
              text: '_________________________________________________________________________________',
              color: 'CBD5E1',
              size: 18
            })
          ]
        }),
        new Paragraph({
          indent: { left: 400 },
          spacing: { after: 30 },
          children: [
            new TextRun({
              text: '_________________________________________________________________________________',
              color: 'CBD5E1',
              size: 18
            })
          ]
        }),
        new Paragraph({
          indent: { left: 400 },
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: '_________________________________________________________________________________',
              color: 'CBD5E1',
              size: 18
            })
          ]
        })
      );
    }
  }

  // 6. LEMBAR KUNCI JAWABAN & PEMBAHASAN GURU
  docChildren.push(
    new Paragraph({
      spacing: { before: 360, after: 80 },
      border: {
        top: { color: '1E3A8A', space: 6, style: BorderStyle.DASHED, size: 8 }
      },
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: '--- LEMBAR PEGANGAN GURU: KUNCI JAWABAN & PEMBAHASAN ---',
          bold: true,
          size: 22,
          color: '1E3A8A',
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: `Paket Soal: ${title} • KKM: ${kkm} • Target: ${targetClass}`,
          italics: true,
          size: 18,
          color: '475569',
          font: 'Calibri'
        })
      ]
    })
  );

  questions.forEach((q, idx) => {
    const isPg = q.type === 'pg';
    const key = isPg ? q.answer : q.answerKey || q.answer || '-';
    docChildren.push(
      new Paragraph({
        spacing: { before: 80, after: 40 },
        children: [
          new TextRun({
            text: `Soal No. ${idx + 1} (${isPg ? 'Pilihan Ganda' : 'Esai'}): `,
            bold: true,
            size: 20,
            font: 'Calibri'
          }),
          new TextRun({
            text: `Kunci Jawaban: ${key}`,
            bold: true,
            color: '047857',
            size: 20,
            font: 'Calibri'
          })
        ]
      })
    );

    if (q.explanation) {
      docChildren.push(
        new Paragraph({
          indent: { left: 360 },
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: `Pembahasan: ${q.explanation}`,
              italics: true,
              size: 18,
              color: '334155',
              font: 'Calibri'
            })
          ]
        })
      );
    }
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1000,
              right: 1000,
              bottom: 1000,
              left: 1000
            }
          }
        },
        children: docChildren
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  const cleanTitle = (title || 'Soal').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanClass = (targetClass || 'Kelas').replace(/[^a-zA-Z0-9_-]/g, '_');
  saveAs(blob, `[Soal]_${cleanTitle}_${cleanClass}.docx`);
}

export interface ModulLatihanSoalWordOptions {
  questions: any[];
  subject: string;
  materiTitle: string;
  grade?: string;
  tahunPelajaran?: string;
  semester?: string;
  teacherName?: string;
  teacherNip?: string;
  schoolName?: string;
  npsn?: string;
  schoolAddress?: string;
  headmasterName?: string;
  headmasterNip?: string;
  tujuanPembelajaran?: string[];
  type?: 'pg' | 'essay' | 'campuran';
  includeAnswerKey?: boolean;
  filename?: string;
  documentTitle?: string;
}

export async function downloadModulLatihanSoalAsWord(options: ModulLatihanSoalWordOptions) {
  const questions = Array.isArray(options.questions) ? options.questions : [];
  if (questions.length === 0) {
    throw new Error('Belum ada butir latihan soal untuk diunduh.');
  }

  const documentTitle = options.documentTitle || 'LATIHAN SOAL EVALUASI MODUL AJAR';

  const subject = options.subject || 'Mata Pelajaran';
  const materiTitle = options.materiTitle || 'Evaluasi Pembelajaran';
  const grade = options.grade || 'Fase E (Kelas X)';
  const tahunPelajaran = options.tahunPelajaran || '2026/2027';
  const semester = options.semester || 'Ganjil';
  const teacherName = options.teacherName || 'Guru Mata Pelajaran';
  const teacherNip = options.teacherNip || '-';
  const schoolName = (options.schoolName || 'SMAN 21 GARUT').toUpperCase();
  const npsn = options.npsn || '20209194';
  const schoolAddress =
    options.schoolAddress || 'Jl. Raya Talegong No. 21, Kec. Talegong, Kab. Garut, Jawa Barat 44167';
  const includeAnswerKey = options.includeAnswerKey !== false;

  const hasPg = questions.some((q) => (q.type || 'pg') === 'pg');
  const hasEssay = questions.some((q) => q.type === 'essay');
  const typeText =
    options.type === 'pg' || (hasPg && !hasEssay)
      ? 'Pilihan Ganda (PG)'
      : options.type === 'essay' || (hasEssay && !hasPg)
      ? 'Esai / Uraian'
      : 'Campuran (Pilihan Ganda & Esai)';

  const tableBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' }
  };

  const createCell = (text: string, isBold = false, widthPct = 50, bgColor?: string) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      shading: bgColor ? { fill: bgColor } : undefined,
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text,
              bold: isBold,
              size: 20,
              font: 'Calibri'
            })
          ],
          spacing: { before: 50, after: 50 }
        })
      ],
      borders: tableBorder
    });

  const docChildren: any[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: 'PEMERINTAH DAERAH PROVINSI JAWA BARAT',
          bold: true,
          size: 22,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: 'DINAS PENDIDIKAN • CABANG DINAS PENDIDIKAN WILAYAH XI',
          bold: true,
          size: 21,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: schoolName,
          bold: true,
          size: 26,
          color: '1E3A8A',
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      border: {
        bottom: { color: '1E3A8A', space: 6, style: BorderStyle.DOUBLE, size: 18 }
      },
      children: [
        new TextRun({
          text: `Alamat: ${schoolAddress} • NPSN: ${npsn}`,
          italics: true,
          size: 18,
          color: '475569',
          font: 'Calibri'
        })
      ]
    }),

    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 40 },
      children: [
        new TextRun({
          text: documentTitle,
          bold: true,
          size: 24,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: `${subject.toUpperCase()} — ${materiTitle.toUpperCase()}`,
          bold: true,
          size: 21,
          color: '1E3A8A',
          font: 'Calibri'
        })
      ]
    }),

    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            createCell('Mata Pelajaran', true, 22, 'F1F5F9'),
            createCell(subject, false, 28),
            createCell('Fase / Kelas', true, 22, 'F1F5F9'),
            createCell(grade, false, 28)
          ]
        }),
        new TableRow({
          children: [
            createCell('Tahun / Semester', true, 22, 'F1F5F9'),
            createCell(`${tahunPelajaran} • ${semester}`, false, 28),
            createCell('Bentuk Soal', true, 22, 'F1F5F9'),
            createCell(typeText, false, 28)
          ]
        }),
        new TableRow({
          children: [
            createCell('Jumlah Soal', true, 22, 'F1F5F9'),
            createCell(`${questions.length} Butir Soal`, false, 28),
            createCell('Guru Pengampu', true, 22, 'F1F5F9'),
            createCell(`${teacherName}${teacherNip && teacherNip !== '-' ? ` (${teacherNip})` : ''}`, false, 28)
          ]
        })
      ]
    }),
    new Paragraph({ spacing: { after: 120 } }),

    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            createCell('Nama Peserta Didik : ...........................................................', false, 55, 'F8FAFC'),
            createCell('Kelas / No. Absen : .........................', false, 45, 'F8FAFC')
          ]
        })
      ]
    }),
    new Paragraph({ spacing: { after: 120 } })
  ];

  if (Array.isArray(options.tujuanPembelajaran) && options.tujuanPembelajaran.length > 0) {
    docChildren.push(
      new Paragraph({
        spacing: { before: 60, after: 40 },
        children: [
          new TextRun({
            text: 'TUJUAN PEMBELAJARAN ACUAN:',
            bold: true,
            size: 20,
            color: '1E3A8A',
            font: 'Calibri'
          })
        ]
      })
    );
    options.tujuanPembelajaran.slice(0, 5).forEach((tp, idx) => {
      docChildren.push(
        new Paragraph({
          indent: { left: 260 },
          spacing: { after: 30 },
          children: [
            new TextRun({
              text: `${idx + 1}. ${String(tp || '').replace(/^\d+[.)]\s*/, '')}`,
              size: 19,
              color: '334155',
              font: 'Calibri'
            })
          ]
        })
      );
    });
    docChildren.push(new Paragraph({ spacing: { after: 80 } }));
  }

  docChildren.push(
    new Paragraph({
      spacing: { before: 80, after: 40 },
      children: [
        new TextRun({
          text: 'PETUNJUK PENGERJAAN:',
          bold: true,
          size: 20,
          color: '1E3A8A',
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      spacing: { after: 30 },
      children: [
        new TextRun({
          text: '1. Bacalah setiap pertanyaan dengan saksama sebelum memilih atau menuliskan jawaban.',
          size: 20,
          font: 'Calibri'
        })
      ]
    }),
    new Paragraph({
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: hasPg && !hasEssay
            ? '2. Pilihlah satu jawaban yang paling tepat (A, B, C, D, atau E) dengan memberi tanda silang (X).'
            : hasEssay && !hasPg
            ? '2. Jawablah setiap pertanyaan uraian secara jelas, terstruktur, dan lengkap.'
            : '2. Untuk soal Pilihan Ganda pilih salah satu huruf (A–E) yang paling tepat, dan jawablah soal Esai secara jelas.',
          size: 20,
          font: 'Calibri'
        })
      ]
    }),

    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 100, after: 100 },
      border: {
        bottom: { color: '94A3B8', space: 4, style: BorderStyle.SINGLE, size: 6 }
      },
      children: [
        new TextRun({
          text: 'DAFTAR BUTIR LATIHAN SOAL',
          bold: true,
          size: 22,
          color: '1E3A8A',
          font: 'Calibri'
        })
      ]
    })
  );

  questions.forEach((q, idx) => {
    const isPg = (q.type || (Array.isArray(q.options) && q.options.length > 0 ? 'pg' : 'essay')) === 'pg';
    const diffLabel =
      q.difficulty === 'mudah' ? 'Mudah' : q.difficulty === 'sukar' ? 'Sukar' : q.difficulty === 'sedang' ? 'Sedang' : '';
    const ptsLabel = Number(q.points) > 0 ? `${Number(q.points)} Poin` : '';
    const metaSuffix = [diffLabel, ptsLabel].filter(Boolean).join(' • ');

    docChildren.push(
      new Paragraph({
        spacing: { before: 120, after: 60 },
        children: [
          new TextRun({
            text: `${idx + 1}. `,
            bold: true,
            size: 22,
            font: 'Calibri'
          }),
          ...(metaSuffix
            ? [
                new TextRun({
                  text: `[${metaSuffix}] `,
                  bold: true,
                  size: 18,
                  color: '475569',
                  font: 'Calibri'
                })
              ]
            : []),
          new TextRun({
            text: q.question || '',
            size: 22,
            font: 'Calibri'
          })
        ]
      })
    );

    if (isPg && Array.isArray(q.options) && q.options.length > 0) {
      q.options.forEach((opt: string, oIdx: number) => {
        const letter = String.fromCharCode(65 + oIdx);
        const cleanOptText = String(opt || '').replace(/^[A-Ea-e][.)]\s*/, '').trim();
        docChildren.push(
          new Paragraph({
            indent: { left: 400 },
            spacing: { after: 35 },
            children: [
              new TextRun({
                text: `${letter}. `,
                bold: true,
                size: 20,
                font: 'Calibri'
              }),
              new TextRun({
                text: cleanOptText,
                size: 20,
                font: 'Calibri'
              })
            ]
          })
        );
      });
    } else {
      docChildren.push(
        new Paragraph({
          indent: { left: 400 },
          spacing: { before: 50, after: 30 },
          children: [
            new TextRun({
              text: 'Jawaban Uraian:',
              italics: true,
              size: 18,
              color: '64748B',
              font: 'Calibri'
            })
          ]
        }),
        ...Array.from({ length: 3 }).map(
          () =>
            new Paragraph({
              indent: { left: 400 },
              spacing: { after: 30 },
              children: [
                new TextRun({
                  text: '_________________________________________________________________________________',
                  color: 'CBD5E1',
                  size: 18
                })
              ]
            })
        )
      );
    }
  });

  if (includeAnswerKey) {
    docChildren.push(
      new Paragraph({
        spacing: { before: 360, after: 80 },
        border: {
          top: { color: '1E3A8A', space: 6, style: BorderStyle.DASHED, size: 8 }
        },
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: '--- LAMPIRAN PEGANGAN GURU: KUNCI JAWABAN & PEMBAHASAN ---',
            bold: true,
            size: 22,
            color: '1E3A8A',
            font: 'Calibri'
          })
        ]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: `${subject} • ${materiTitle} (${grade})`,
            italics: true,
            size: 18,
            color: '475569',
            font: 'Calibri'
          })
        ]
      })
    );

    questions.forEach((q, idx) => {
      const isPg = (q.type || (Array.isArray(q.options) && q.options.length > 0 ? 'pg' : 'essay')) === 'pg';
      const key = isPg ? q.answer || '-' : q.answerKey || q.answer || '-';
      docChildren.push(
        new Paragraph({
          spacing: { before: 80, after: 30 },
          children: [
            new TextRun({
              text: `No. ${idx + 1} (${isPg ? 'Pilihan Ganda' : 'Esai'}): `,
              bold: true,
              size: 20,
              font: 'Calibri'
            }),
            new TextRun({
              text: `Kunci: ${key}`,
              bold: true,
              color: '047857',
              size: 20,
              font: 'Calibri'
            })
          ]
        })
      );

      if (q.explanation) {
        docChildren.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 50 },
            children: [
              new TextRun({
                text: `Pembahasan: ${q.explanation}`,
                italics: true,
                size: 18,
                color: '334155',
                font: 'Calibri'
              })
            ]
          })
        );
      }
    });
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1000,
              right: 1000,
              bottom: 1000,
              left: 1000
            }
          }
        },
        children: docChildren
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  const cleanSubject = subject.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanMateri = materiTitle.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  const finalName = options.filename || `Latihan_Soal_${cleanSubject}_${cleanMateri}.docx`;
  saveAs(blob, finalName);
}

export function extractExercisesFromBahanAjar(content: any): any[] {
  if (!content || typeof content !== 'object') return [];

  const collected: any[] = [];
  const seenQuestions = new Set<string>();

  const pushNormalized = (raw: any, idx: number, defaultDifficulty = 'sedang') => {
    if (!raw || typeof raw !== 'object') return;
    const questionText = String(raw.pertanyaan || raw.question || raw.tantanganSoal || '').trim();
    if (!questionText) return;
    const dedupKey = questionText.toLowerCase();
    if (seenQuestions.has(dedupKey)) return;
    seenQuestions.add(dedupKey);

    const rawOptions = Array.isArray(raw.opsi)
      ? raw.opsi
      : Array.isArray(raw.options)
      ? raw.options
      : Array.isArray(raw.opsiJawaban)
      ? raw.opsiJawaban
      : [];

    const cleanOptions = rawOptions
      .map((opt: any) => String(opt || '').replace(/^[A-Ea-e][.)]\s*/, '').trim())
      .filter(Boolean);

    const rawType = String(raw.tipe || raw.type || '').toLowerCase();
    const inferredType: 'pg' | 'essay' =
      rawType === 'essay' || rawType === 'uraian'
        ? 'essay'
        : rawType === 'pg' || cleanOptions.length > 0
        ? 'pg'
        : 'essay';

    const answerRaw = String(raw.kunci ?? raw.answer ?? raw.answerKey ?? raw.kunciJawaban ?? '').trim();
    const explanation = String(raw.pembahasan ?? raw.explanation ?? raw.penjelasan ?? '').trim();

    collected.push({
      id: raw.id || `ba-q-${collected.length + 1}-${idx}`,
      type: inferredType,
      question: questionText,
      options: inferredType === 'pg' ? cleanOptions : undefined,
      answer: inferredType === 'pg' ? answerRaw || 'A' : undefined,
      answerKey: inferredType === 'essay' ? answerRaw || '-' : undefined,
      explanation,
      points: Number(raw.points || raw.poin) || (inferredType === 'essay' ? 20 : 10),
      difficulty: raw.difficulty || defaultDifficulty
    });
  };

  if (Array.isArray(content.latihanSoalTambahan)) {
    content.latihanSoalTambahan.forEach((item: any, idx: number) => pushNormalized(item, idx));
  }
  if (Array.isArray(content.modulDigital?.latihanSoal)) {
    content.modulDigital.latihanSoal.forEach((item: any, idx: number) => pushNormalized(item, idx));
  }
  if (Array.isArray(content.interactiveQuestions)) {
    content.interactiveQuestions.forEach((item: any, idx: number) => pushNormalized(item, idx));
  }
  if (Array.isArray(content.gamifikasi?.kuisInteraktif)) {
    content.gamifikasi.kuisInteraktif.forEach((item: any, idx: number) => pushNormalized(item, idx));
  }
  if (collected.length === 0 && Array.isArray(content.gamifikasi?.tantanganBerlevel)) {
    content.gamifikasi.tantanganBerlevel.forEach((item: any, idx: number) => pushNormalized(item, idx));
  }

  return collected;
}

export async function downloadBahanAjarLatihanSoalAsWord(
  options: Omit<ModulLatihanSoalWordOptions, 'documentTitle'>
) {
  const cleanSubject = (options.subject || 'Mapel').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanMateri = (options.materiTitle || 'Bahan_Ajar')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  return downloadModulLatihanSoalAsWord({
    ...options,
    documentTitle: 'LATIHAN SOAL EVALUASI BAHAN AJAR',
    filename: options.filename || `Latihan_Soal_Bahan_Ajar_${cleanSubject}_${cleanMateri}.docx`
  });
}

