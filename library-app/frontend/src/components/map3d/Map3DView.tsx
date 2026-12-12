import React, { useMemo, useEffect, useRef } from 'react';
import { View, ActivityIndicator, Platform } from 'react-native';
import { WebView } from 'react-native-webview';
import { LayoutConfig, ShelfItem } from '../../types';
import { postToMap, parseMapMessage } from './bridge';
import { buildSceneHtml } from './scene/buildSceneHtml';
import { CUSTOM_WALL_LOGO_DATA_URI } from '../../services/logoData';

interface Map3DViewProps {
  layout: LayoutConfig | null;
  selectedShelfId: string | null;
  onSelectShelf: (shelf: ShelfItem) => void;
  onSelectLibrarian?: () => void;
  hideLibrarian?: boolean;
  arrowShelfId?: string | null;
}

export const Map3DView: React.FC<Map3DViewProps> = ({
  layout,
  selectedShelfId,
  onSelectShelf,
  onSelectLibrarian,
  hideLibrarian = false,
  arrowShelfId = null
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const webViewRef = useRef<any>(null);
  const initialSelectedRef = useRef<string | null>(selectedShelfId);
  const initialArrowShelfRef = useRef<string | null>(arrowShelfId);

  useEffect(() => {
    postToMap(
      { iframe: iframeRef.current, webView: webViewRef.current },
      { type: 'SELECT_SHELF', shelfId: selectedShelfId }
    );
  }, [selectedShelfId]);

  useEffect(() => {
    initialArrowShelfRef.current = arrowShelfId;
    postToMap(
      { iframe: iframeRef.current, webView: webViewRef.current },
      { type: 'POINT_SHELF_ARROW', shelfId: arrowShelfId }
    );
  }, [arrowShelfId]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const handleWebMessage = (event: MessageEvent) => {
      const msg = parseMapMessage(event.data);
      if (msg?.type === 'SHELF_SELECTED') {
        onSelectShelf(msg.item);
      } else if (msg?.type === 'LIBRARIAN_SELECTED') {
        onSelectLibrarian?.();
      }
    };

    window.addEventListener('message', handleWebMessage);
    return () => window.removeEventListener('message', handleWebMessage);
  }, [onSelectShelf, onSelectLibrarian]);

  const htmlContent = useMemo(() => {
    if (!layout) return '';

    return buildSceneHtml({
      layout,
      initialSelectedShelfId: initialSelectedRef.current,
      initialArrowShelfId: initialArrowShelfRef.current,
      hideLibrarian,
      logoDataUri: CUSTOM_WALL_LOGO_DATA_URI
    });
  }, [layout]);

  if (!layout) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100">
        <ActivityIndicator size="large" color="#0284c7" />
      </View>
    );
  }

  if (Platform.OS === 'web') {
    return (
      <View className="flex-1 w-full h-full bg-slate-100 overflow-hidden">
        <iframe
          ref={iframeRef}
          srcDoc={htmlContent}
          style={{ width: '100%', height: '100%', border: 'none' }}
          title="3D Library Map"
        />
      </View>
    );
  }

  const handleMessage = (event: any) => {
    const msg = parseMapMessage(event.nativeEvent.data, (err) =>
      console.warn('Failed to parse WebView message:', err)
    );
    if (msg?.type === 'SHELF_SELECTED') {
      onSelectShelf(msg.item);
    } else if (msg?.type === 'LIBRARIAN_SELECTED') {
      onSelectLibrarian?.();
    }
  };

  return (
    <View className="flex-1 bg-slate-100 overflow-hidden">
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: htmlContent }}
        onMessage={handleMessage}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        className="flex-1"
      />
    </View>
  );
};
