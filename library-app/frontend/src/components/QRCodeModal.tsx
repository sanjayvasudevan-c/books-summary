import React, { useMemo, useState } from 'react';
import { View, Text, Modal, Pressable, Platform } from 'react-native';
import Svg, { Rect, Path } from 'react-native-svg';
import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import { Book } from '../types';
import { generateQRCode, QRCodeMatrix } from '../services/qrEngine';
import { formatShelfAndRow } from '../utils/shelfUtils';

interface QRCodeModalProps {
  visible: boolean;
  book: Book | null;
  onClose: () => void;
}

const DownloadIcon: React.FC<{ color?: string }> = ({ color = '#ffffff' }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
    <Path
      d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

// Pure TypeScript CRC32 + Adler32 + Uncompressed PNG encoder for QR Matrix -> Real PNG file
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(4 + 4 + data.length + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(triple >> 18) & 63];
    out += chars[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? chars[triple & 63] : '=';
  }
  return out;
}

function encodeQrMatrixToPngBytes(matrix: QRCodeMatrix, scale = 12, quiet = 4): Uint8Array {
  const modulesTotal = matrix.size + quiet * 2;
  const imgSize = modulesTotal * scale;
  const rowStride = 1 + imgSize; // filter byte + 8-bit grayscale pixels
  const raw = new Uint8Array(rowStride * imgSize);

  for (let y = 0; y < imgSize; y++) {
    const rowOffset = y * rowStride;
    raw[rowOffset] = 0; // filter type 0
    const modY = Math.floor(y / scale) - quiet;
    for (let x = 0; x < imgSize; x++) {
      const modX = Math.floor(x / scale) - quiet;
      const isDark =
        modY >= 0 &&
        modY < matrix.size &&
        modX >= 0 &&
        modX < matrix.size &&
        matrix.modules[modY][modX];
      raw[rowOffset + 1 + x] = isDark ? 15 : 255;
    }
  }

  // Zlib stream using uncompressed DEFLATE stored blocks (max 65535 bytes each)
  const blocks: Uint8Array[] = [];
  for (let offset = 0; offset < raw.length; offset += 65535) {
    const slice = raw.subarray(offset, Math.min(offset + 65535, raw.length));
    const isFinal = offset + 65535 >= raw.length ? 1 : 0;
    const block = new Uint8Array(5 + slice.length);
    block[0] = isFinal;
    block[1] = slice.length & 0xff;
    block[2] = (slice.length >> 8) & 0xff;
    const nlen = (~slice.length) & 0xffff;
    block[3] = nlen & 0xff;
    block[4] = (nlen >> 8) & 0xff;
    block.set(slice, 5);
    blocks.push(block);
  }

  const zlibLen = 2 + blocks.reduce((s, b) => s + b.length, 0) + 4;
  const zlib = new Uint8Array(zlibLen);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  let pos = 2;
  for (const b of blocks) {
    zlib.set(b, pos);
    pos += b.length;
  }
  new DataView(zlib.buffer).setUint32(pos, adler32(raw), false);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, imgSize, false);
  ihdrView.setUint32(4, imgSize, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const cIHDR = makePngChunk('IHDR', ihdr);
  const cIDAT = makePngChunk('IDAT', zlib);
  const cIEND = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(sig.length + cIHDR.length + cIDAT.length + cIEND.length);
  let p = 0;
  png.set(sig, p);
  p += sig.length;
  png.set(cIHDR, p);
  p += cIHDR.length;
  png.set(cIDAT, p);
  p += cIDAT.length;
  png.set(cIEND, p);

  return png;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({ visible, book, onClose }) => {
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  const qrMatrix = useMemo(() => {
    if (!book) return null;
    return generateQRCode(book.id);
  }, [book]);

  if (!book || !qrMatrix) return null;

  const svgSize = 200;
  const cellSize = svgSize / (qrMatrix.size + 4);
  const readableLocation = formatShelfAndRow(book.shelfId, book.row);

  const handleDownloadLabel = async () => {
    setDownloadStatus(null);
    const safeFileName = `${book.id.replace(/[^a-zA-Z0-9_-]/g, '_')}-qr.png`;

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        const scale = 2;
        const width = 440;
        const height = 520;
        const canvas = document.createElement('canvas');
        canvas.width = width * scale;
        canvas.height = height * scale;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.scale(scale, scale);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          const shortTitle =
            book.title.length > 34 ? `${book.title.slice(0, 31)}...` : book.title;
          ctx.fillText(shortTitle, width / 2, 42);

          ctx.fillStyle = '#475569';
          ctx.font = '14px sans-serif';
          ctx.fillText(readableLocation, width / 2, 68);

          const qrDrawSize = 320;
          const qrOriginX = (width - qrDrawSize) / 2;
          const qrOriginY = 92;
          const modSize = qrDrawSize / (qrMatrix.size + 4);
          ctx.fillStyle = '#0f172a';
          qrMatrix.modules.forEach((rowArr, r) => {
            rowArr.forEach((isDark, c) => {
              if (isDark) {
                ctx.fillRect(
                  qrOriginX + (c + 2) * modSize,
                  qrOriginY + (r + 2) * modSize,
                  Math.ceil(modSize),
                  Math.ceil(modSize)
                );
              }
            });
          });

          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 16px monospace';
          ctx.fillText(book.id, width / 2, 452);

          ctx.fillStyle = '#64748b';
          ctx.font = '12px sans-serif';
          ctx.fillText(book.category, width / 2, 478);

          const dataUrl = canvas.toDataURL('image/png');
          const link = document.createElement('a');
          link.href = dataUrl;
          link.download = safeFileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setDownloadStatus('Saved PNG to Downloads');
          return;
        }
      } catch {
        setDownloadStatus('Unable to download PNG');
        return;
      }
    }

    // Native (Android / iOS): Encode real PNG -> write to cache -> save to device Gallery
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        setDownloadStatus('Gallery permission required to save PNG');
        return;
      }
      const pngBytes = encodeQrMatrixToPngBytes(qrMatrix, 14, 4);
      const outFile = new File(Paths.cache, safeFileName);
      outFile.write(pngBytes);
      await MediaLibrary.saveToLibraryAsync(outFile.uri);
      setDownloadStatus('PNG saved to Photos / Gallery');
    } catch (err: any) {
      setDownloadStatus(err?.message || 'Failed to save PNG');
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent={true} onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        className="flex-1 items-center justify-center bg-black/55 p-6"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 items-center shadow-2xl"
        >
          <Text className="text-base font-black text-slate-900 text-center mb-0.5" numberOfLines={2}>
            {book.title}
          </Text>
          <Text className="text-xs text-slate-500 mb-3">{book.author}</Text>

          {/* Authentic Scannable QR Matrix Code Container */}
          <View className="p-3 bg-white border-2 border-slate-900 rounded-xl items-center justify-center my-1 shadow-sm">
            <Svg width={svgSize} height={svgSize} viewBox={`0 0 ${svgSize} ${svgSize}`}>
              <Rect x="0" y="0" width={svgSize} height={svgSize} fill="#ffffff" />
              {qrMatrix.modules.map((row, r) =>
                row.map((isDark, c) => {
                  if (!isDark) return null;
                  return (
                    <Rect
                      key={`${r}-${c}`}
                      x={(c + 2) * cellSize}
                      y={(r + 2) * cellSize}
                      width={cellSize + 0.1}
                      height={cellSize + 0.1}
                      fill="#0f172a"
                    />
                  );
                })
              )}
            </Svg>
          </View>

          {/* Reference payload & Human-Readable Shelf Location */}
          <View className="bg-slate-100 px-3.5 py-1.5 rounded-lg mt-3 mb-1.5 flex-row items-center">
            <Text className="text-xs font-mono text-slate-900 font-bold tracking-wider">{book.id}</Text>
          </View>
          <Text className="text-xs font-bold text-slate-700 text-center mb-1">
            {readableLocation}
          </Text>
          <Text className="text-[11px] text-slate-400 text-center mb-4">
            {book.category}
          </Text>

          {/* Download / Save QR PNG Button */}
          <Pressable
            onPress={handleDownloadLabel}
            style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}
            className="w-full py-3 bg-sky-600 rounded-lg flex-row items-center justify-center mb-2"
          >
            <DownloadIcon color="#ffffff" />
            <Text className="text-xs font-bold text-white uppercase tracking-wider ml-2">
              Download QR PNG
            </Text>
          </Pressable>

          {downloadStatus && (
            <Text className="text-[11px] font-semibold text-emerald-700 mb-2">
              {downloadStatus}
            </Text>
          )}

          <Pressable
            onPress={onClose}
            className="w-full py-2.5 bg-slate-100 rounded-lg items-center active:bg-slate-200"
          >
            <Text className="text-xs font-bold text-slate-700 uppercase tracking-wider">Close</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
};
