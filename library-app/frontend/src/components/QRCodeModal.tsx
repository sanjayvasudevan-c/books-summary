import React, { useMemo, useState } from 'react';
import { View, Text, Modal, Pressable, Platform } from 'react-native';
import Svg, { Rect, Path } from 'react-native-svg';
import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import { Book } from '../types';
import { generateQRCode } from '../services/qrEngine';
import { uint8ToBase64, encodeQrMatrixToPngBytes } from '../utils/png';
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
