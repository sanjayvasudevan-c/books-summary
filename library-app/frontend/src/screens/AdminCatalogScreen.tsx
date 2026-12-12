import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  Pressable,
  FlatList,
  TextInput,
  Modal,
  ScrollView,
  Platform
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Defs, ClipPath, Rect } from 'react-native-svg';
import { LibraryApiService } from '../services/api';
import { LendingService } from '../services/lendingService';
import { AuthService } from '../services/authService';
import { QRCodeModal } from '../components/QRCodeModal';
import { Map3DView } from '../components/Map3DView';
import { ShelfBooksModal } from '../components/ShelfBooksModal';
import { AdminBottomNavBar, AdminNavTab } from '../components/BottomNavBar';
import { formatShelfAndRow, getReadableShelfName } from '../utils/shelfUtils';
import { formatDisplayDate, parseLibraryDate } from '../utils/dateUtils';
import { Book, Category, LayoutConfig, ShelfItem, ActiveRequest } from '../types';

interface AdminCatalogScreenProps {
  onBack?: () => void;
  onSignOut?: () => void;
}

interface ReshelveItem {
  id: string;
  bookId: string;
  bookTitle: string;
  shelfId: string;
  row: number;
  returnedDate: string; // YYYY-MM-DD
  reshelved: boolean;
}

const RESHELVE_STORAGE_KEY = 'admin_reshelve_queue_v2';

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toIsoDay(dateStr?: string): string {
  const d = parseLibraryDate(dateStr);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const HistoryIcon: React.FC<{ color?: string }> = ({ color = '#0284c7' }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth={2} />
    <Path d="M12 6v6l4 2" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const CheckMarkIcon: React.FC<{ color?: string }> = ({ color = '#16a34a' }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path
      d="M5 13l4 4L19 7"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const Cube3DIcon: React.FC<{ color?: string }> = ({ color = '#ffffff' }) => (
  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 2l9 5v10l-9 5-9-5V7l9-5z"
      stroke={color}
      strokeWidth={2}
      strokeLinejoin="round"
    />
    <Path d="M12 22V12M21 7l-9 5-9-5" stroke={color} strokeWidth={1.8} />
  </Svg>
);

const ChevronLeftIcon: React.FC<{ color?: string }> = ({ color = '#0f172a' }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path
      d="M15 18l-6-6 6-6"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const ProfileAvatar: React.FC<{ size?: number }> = ({ size = 112 }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100">
    <Defs>
      <ClipPath id="adminAvatarClip">
        <Circle cx="50" cy="50" r="50" />
      </ClipPath>
    </Defs>
    <Rect x="0" y="0" width="100" height="100" rx="50" fill="#cbd5e1" />
    <Circle cx="50" cy="36" r="17" fill="#64748b" clipPath="url(#adminAvatarClip)" />
    <Path
      d="M16 96c2-20 16-32 34-32s32 12 34 32"
      fill="#64748b"
      clipPath="url(#adminAvatarClip)"
    />
  </Svg>
);

const TermsDocIcon: React.FC<{ color?: string }> = ({ color = '#334155' }) => (
  <Svg width={19} height={19} viewBox="0 0 24 24" fill="none">
    <Path
      d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M14 2v6h6M8 13h8M8 17h6"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const ChevronRightIcon: React.FC<{ color?: string }> = ({ color = '#64748b' }) => (
  <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
    <Path
      d="M9 18l6-6-6-6"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const LogoutArrowCircleIcon: React.FC<{ color?: string }> = ({ color = '#dc2626' }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9.5" stroke={color} strokeWidth={1.9} />
    <Path
      d="M8.5 12h7M12.5 9l3 3-3 3"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const CloseXIcon: React.FC<{ color?: string }> = ({ color = '#ffffff' }) => (
  <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
    <Path
      d="M18 6L6 18M6 6l12 12"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const AdminCatalogScreen: React.FC<AdminCatalogScreenProps> = ({ onSignOut }) => {
  const insets = useSafeAreaInsets();
  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [layout, setLayout] = useState<LayoutConfig | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<AdminNavTab>('home');

  // Full-screen 3D map modal & guided reshelve state
  const [mapModalVisible, setMapModalVisible] = useState(false);
  const [guidedReshelveOpen, setGuidedReshelveOpen] = useState(false);
  const [hasDismissedGuideOnce, setHasDismissedGuideOnce] = useState(false);

  const [selectedShelf, setSelectedShelf] = useState<ShelfItem | null>(null);
  const [shelfModalVisible, setShelfModalVisible] = useState(false);

  const [pendingBorrows, setPendingBorrows] = useState<ActiveRequest[]>([]);
  const [pendingReturns, setPendingReturns] = useState<ActiveRequest[]>([]);
  const [reshelveQueue, setReshelveQueue] = useState<ReshelveItem[]>([]);
  const [showOlderHistory, setShowOlderHistory] = useState(false);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [selectedBookForQR, setSelectedBookForQR] = useState<Book | null>(null);
  const [termsModalVisible, setTermsModalVisible] = useState(false);

  // Book Audit History Modal
  const [auditModalVisible, setAuditModalVisible] = useState(false);
  const [auditBook, setAuditBook] = useState<Book | null>(null);

  // Form State for Add Book
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [shelfId, setShelfId] = useState('SH-CS-1');
  const [row, setRow] = useState('1');

  useEffect(() => {
    AsyncStorage.getItem(RESHELVE_STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setReshelveQueue(parsed);
        }
      })
      .catch(() => {});
  }, []);

  const persistReshelveQueue = (next: ReshelveItem[]) => {
    setReshelveQueue(next);
    AsyncStorage.setItem(RESHELVE_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  };

  useEffect(() => {
    loadCatalog();

    const unsubBooks = LibraryApiService.subscribeToBooks(() => loadCatalog());
    const unsubLending = LendingService.subscribe(() => loadCatalog());
    return () => {
      unsubBooks();
      unsubLending();
    };
  }, []);

  const loadCatalog = async () => {
    const [bRes, cRes, lRes, pBorrows, pReturns] = await Promise.all([
      LibraryApiService.getBooks(),
      LibraryApiService.getCategories(),
      LibraryApiService.getLayout(),
      LendingService.getPendingBorrowRequests(),
      LendingService.getPendingReturnRequests()
    ]);
    setBooks(bRes);
    setCategories(cRes);
    setLayout(lRes);
    setPendingBorrows(pBorrows);
    setPendingReturns(pReturns);
  };

  const handleApproveBorrow = async (requestId: string) => {
    setActionError(null);
    setBusyRequestId(requestId);
    try {
      await LendingService.approveBorrowRequest(requestId);
      await loadCatalog();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to approve borrow request.');
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleDeclineBorrow = async (requestId: string) => {
    setActionError(null);
    setBusyRequestId(requestId);
    try {
      await LendingService.declineBorrowRequest(requestId);
      await loadCatalog();
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleConfirmReturn = async (req: ActiveRequest) => {
    setActionError(null);
    setBusyRequestId(req.id);
    try {
      const ok = await LendingService.confirmReturnRequest(req.id);
      if (ok) {
        const matchedBook = books.find((b) => b.id === req.bookId);
        const item: ReshelveItem = {
          id: `RESHELVE-${req.id}-${Date.now()}`,
          bookId: req.bookId,
          bookTitle: req.bookTitle,
          shelfId: matchedBook?.shelfId || req.shelfId,
          row: matchedBook?.row || 1,
          returnedDate: getTodayIso(),
          reshelved: false
        };
        persistReshelveQueue([item, ...reshelveQueue]);
      }
      await loadCatalog();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to confirm return.');
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleMarkReshelved = (reshelveId: string) => {
    const next = reshelveQueue.map((item) =>
      item.id === reshelveId ? { ...item, reshelved: true } : item
    );
    persistReshelveQueue(next);
  };

  const handleDeclineReturn = async (requestId: string) => {
    setActionError(null);
    setBusyRequestId(requestId);
    try {
      await LendingService.declineReturnRequest(requestId);
      await loadCatalog();
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleSaveBook = async () => {
    if (!title.trim() || !author.trim()) return;

    const newBook = await LibraryApiService.addBook({
      title: title.trim(),
      author: author.trim(),
      category,
      shelfId,
      row: parseInt(row, 10) || 1
    });

    setTitle('');
    setAuthor('');
    setModalVisible(false);
    await loadCatalog();

    setSelectedBookForQR(newBook);
    setQrModalVisible(true);
  };

  const handleDeleteBook = async (id: string) => {
    await LibraryApiService.deleteBook(id);
    await loadCatalog();
  };

  const handleOpenAddFromShelfRow = (shelf: ShelfItem, rowNum: number) => {
    setCategory(shelf.category || 'Computer Science');
    setShelfId(shelf.shelfId || shelf.id);
    setRow(String(rowNum));
    setShelfModalVisible(false);
    setModalVisible(true);
  };

  const handleMoveBookRow = async (book: Book, newRow: number) => {
    if (book.row === newRow) return;
    await LibraryApiService.updateBook(book.id, {
      title: book.title,
      author: book.author,
      category: book.category,
      shelfId: book.shelfId,
      row: newRow,
      description: book.description
    });
    await loadCatalog();
  };

  const currentAdmin = AuthService.getCurrentUser();
  const liveAuditBook = auditBook
    ? books.find((b) => b.id === auditBook.id) || auditBook
    : null;

  const filteredBooks = books.filter((b) => {
    const q = searchQuery.toLowerCase();
    const readableShelf = getReadableShelfName(b.shelfId, layout).toLowerCase();
    return (
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q) ||
      readableShelf.includes(q) ||
      b.id.toLowerCase().includes(q)
    );
  });

  const availableShelvesForCategory =
    layout?.items.filter(
      (it): it is ShelfItem => it.type === 'shelf' && it.category === category
    ) || [];

  const safeTopPadding = Math.max(insets.top, Platform.OS === 'android' ? 24 : 16);
  const safeBottomPadding = Math.max(insets.bottom, 16);
  const totalPending = pendingBorrows.length + pendingReturns.length;
  const activeBorrowedCount = books.filter(
    (b) => b.status === 'borrowed' || b.status === 'return_pending'
  ).length;

  const pendingReshelve = useMemo(
    () => reshelveQueue.filter((item) => !item.reshelved),
    [reshelveQueue]
  );

  const activeGuideItem = pendingReshelve[0] || null;
  const todayIso = getTodayIso();

  const todayReturnsList = useMemo(
    () => reshelveQueue.filter((item) => item.returnedDate === todayIso),
    [reshelveQueue, todayIso]
  );

  // Google Photos-style grouped return history across reshelveQueue + book.history
  const groupedHistoryDays = useMemo(() => {
    const dayMap = new Map<
      string,
      { id: string; bookTitle: string; bookId: string; shelfId: string; row: number; reshelved: boolean }[]
    >();

    for (const item of reshelveQueue) {
      const dayKey = item.returnedDate || todayIso;
      if (!dayMap.has(dayKey)) dayMap.set(dayKey, []);
      dayMap.get(dayKey)!.push(item);
    }

    for (const b of books) {
      for (const h of b.history || []) {
        if (h.returnedDate) {
          const dayKey = toIsoDay(h.returnedDate);
          if (!dayMap.has(dayKey)) dayMap.set(dayKey, []);
          const arr = dayMap.get(dayKey)!;
          if (!arr.some((x) => x.bookId === b.id)) {
            arr.push({
              id: `${b.id}-${h.loanId}`,
              bookTitle: b.title,
              bookId: b.id,
              shelfId: b.shelfId,
              row: b.row,
              reshelved: true
            });
          }
        }
      }
    }

    return Array.from(dayMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dayIso, items]) => ({
        dayIso,
        label: dayIso === todayIso ? `Today • ${formatDisplayDate(dayIso)}` : formatDisplayDate(dayIso),
        items
      }));
  }, [reshelveQueue, books, todayIso]);

  return (
    <View className="flex-1 bg-appBg relative">
      <View className="flex-1">
        {/* ========================================================= */}
        {/* TAB 1: HOME (SMALL 3D PREVIEW + STATS + BLUE/GREEN QUEUES)*/}
        {/* ========================================================= */}
        {activeTab === 'home' && (
          <ScrollView
            className="flex-1 bg-appBg"
            contentContainerStyle={{
              paddingTop: safeTopPadding + 8,
              paddingHorizontal: 20,
              paddingBottom: 130
            }}
            showsVerticalScrollIndicator={false}
          >
            {/* Small Non-Intrusive 3D Library Preview at Top Center with '3D' Badge in Bottom-Left */}
            <Pressable
              onPress={() => {
                setGuidedReshelveOpen(false);
                setMapModalVisible(true);
              }}
              style={({ pressed }) => [{ opacity: pressed ? 0.92 : 1 }]}
              className="w-full h-44 rounded-xl overflow-hidden bg-slate-200 relative mb-6 shadow-xs"
            >
              <View pointerEvents="none" className="flex-1">
                <Map3DView
                  layout={layout}
                  selectedShelfId={null}
                  onSelectShelf={() => {}}
                  hideLibrarian={true}
                  arrowShelfId={activeGuideItem?.shelfId || null}
                />
              </View>

              {/* Bottom-Left 3D Icon & Label */}
              <View className="absolute bottom-3 left-3 bg-slate-900/85 px-3 py-1.5 rounded-lg flex-row items-center">
                <Cube3DIcon color="#ffffff" />
                <Text className="text-xs font-black text-white ml-1.5">3D</Text>
              </View>
            </Pressable>

            {/* Library Stats Moved From Profile (Issued | Pending | Books) */}
            <View className="py-2 flex-row items-center mb-5">
              <View className="flex-1 flex-row items-baseline justify-center">
                <Text
                  style={[
                    { fontSize: 26 },
                    Platform.select({
                      android: { fontFamily: 'sans-serif-black', fontWeight: '900' as const },
                      default: { fontWeight: '900' as const }
                    })
                  ]}
                  className="text-slate-900"
                >
                  {activeBorrowedCount}
                </Text>
                <Text className="text-xs font-semibold text-slate-500 ml-1.5">Issued</Text>
              </View>

              <View className="w-[1px] h-6 bg-slate-300/60" />

              <View className="flex-1 flex-row items-baseline justify-center">
                <Text
                  style={[
                    { fontSize: 26 },
                    Platform.select({
                      android: { fontFamily: 'sans-serif-black', fontWeight: '900' as const },
                      default: { fontWeight: '900' as const }
                    })
                  ]}
                  className="text-slate-900"
                >
                  {totalPending}
                </Text>
                <Text className="text-xs font-semibold text-slate-500 ml-1.5">Pending</Text>
              </View>

              <View className="w-[1px] h-6 bg-slate-300/60" />

              <View className="flex-1 flex-row items-baseline justify-center">
                <Text
                  style={[
                    { fontSize: 26 },
                    Platform.select({
                      android: { fontFamily: 'sans-serif-black', fontWeight: '900' as const },
                      default: { fontWeight: '900' as const }
                    })
                  ]}
                  className="text-slate-900"
                >
                  {books.length}
                </Text>
                <Text className="text-xs font-semibold text-slate-500 ml-1.5">Books</Text>
              </View>
            </View>

            {actionError && (
              <View className="bg-rose-50 rounded-xl p-3 mb-4 flex-row items-center justify-between">
                <Text className="text-xs font-semibold text-rose-700 flex-1 mr-2">
                  {actionError}
                </Text>
                <Pressable onPress={() => setActionError(null)}>
                  <Text className="text-xs font-bold text-rose-900">Dismiss</Text>
                </Pressable>
              </View>
            )}

            {/* Blue Box: Borrow Notifications */}
            <View className="bg-sky-50 rounded-xl p-4 mb-4">
              <View className="flex-row items-center justify-between mb-3">
                <Text className="text-xs font-black text-sky-900 uppercase tracking-wider">
                  Borrow Requests ({pendingBorrows.length})
                </Text>
              </View>

              {pendingBorrows.length === 0 ? (
                <Text className="text-xs text-sky-700/70 py-2">
                  No pending borrow requests right now.
                </Text>
              ) : (
                pendingBorrows.map((item) => {
                  const isBusy = busyRequestId === item.id;
                  const matchedBook = books.find((b) => b.id === item.bookId);
                  const readableLoc = formatShelfAndRow(
                    matchedBook?.shelfId || item.shelfId,
                    matchedBook?.row,
                    layout
                  );
                  return (
                    <View key={item.id} className="bg-white rounded-lg p-3.5 mb-2.5">
                      <Text className="text-sm font-bold text-slate-900">{item.bookTitle}</Text>
                      <Text className="text-xs text-slate-500 mt-0.5">
                        {item.studentName} • {readableLoc}
                      </Text>
                      <View className="flex-row items-center mt-3">
                        <Pressable
                          onPress={() => handleApproveBorrow(item.id)}
                          disabled={isBusy}
                          className="flex-1 py-2 rounded-lg bg-sky-600 items-center mr-2"
                        >
                          <Text className="text-xs font-bold text-white">
                            {isBusy ? 'Approving...' : 'Approve'}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => handleDeclineBorrow(item.id)}
                          disabled={isBusy}
                          className="px-4 py-2 rounded-lg bg-slate-100 items-center"
                        >
                          <Text className="text-xs font-bold text-slate-600">Decline</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </View>

            {/* Green Box: Return / Withdrawal Notifications */}
            <View className="bg-emerald-50 rounded-xl p-4">
              <View className="flex-row items-center justify-between mb-3">
                <Text className="text-xs font-black text-emerald-900 uppercase tracking-wider">
                  Return Verifications ({pendingReturns.length})
                </Text>
              </View>

              {pendingReturns.length === 0 ? (
                <Text className="text-xs text-emerald-700/70 py-2">
                  No pending return verifications right now.
                </Text>
              ) : (
                pendingReturns.map((item) => {
                  const isBusy = busyRequestId === item.id;
                  const matchedBook = books.find((b) => b.id === item.bookId);
                  const readableLoc = formatShelfAndRow(
                    matchedBook?.shelfId || item.shelfId,
                    matchedBook?.row,
                    layout
                  );
                  return (
                    <View key={item.id} className="bg-white rounded-lg p-3.5 mb-2.5">
                      <Text className="text-sm font-bold text-slate-900">{item.bookTitle}</Text>
                      <Text className="text-xs text-slate-500 mt-0.5">
                        {item.studentName} • Goes to {readableLoc}
                      </Text>
                      <View className="flex-row items-center mt-3">
                        <Pressable
                          onPress={() => handleConfirmReturn(item)}
                          disabled={isBusy}
                          className="flex-1 py-2 rounded-lg bg-emerald-600 items-center mr-2"
                        >
                          <Text className="text-xs font-bold text-white">
                            {isBusy ? 'Confirming...' : 'Confirm Return'}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => handleDeclineReturn(item.id)}
                          disabled={isBusy}
                          className="px-4 py-2 rounded-lg bg-slate-100 items-center"
                        >
                          <Text className="text-xs font-bold text-slate-600">Reject</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </ScrollView>
        )}

        {/* ========================================================= */}
        {/* TAB 2: CATALOG INVENTORY                                  */}
        {/* ========================================================= */}
        {activeTab === 'catalog' && (
          <View className="flex-1 bg-appBg">
            <View
              style={{ paddingTop: safeTopPadding + 8 }}
              className="px-5 pb-3 flex-row items-center justify-between"
            >
              <Text className="text-xl font-black text-slate-900 tracking-tight">
                Catalog
              </Text>
              <Pressable
                onPress={() => setModalVisible(true)}
                style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}
                className="px-4 py-2 bg-slate-900 rounded-full items-center justify-center"
              >
                <Text className="text-xs font-bold text-white">+ Add Book</Text>
              </Pressable>
            </View>

            <View className="px-5 pb-3">
              <TextInput
                placeholder={`Search from ${books.length} books`}
                placeholderTextColor="#64748b"
                value={searchQuery}
                onChangeText={setSearchQuery}
                className="bg-white text-slate-900 px-4 py-3 rounded-full text-sm"
              />
            </View>

            <FlatList
              data={filteredBooks}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isBorrowed = item.status === 'borrowed';
                const isPendingReturn = item.status === 'return_pending';
                const readableLocation = formatShelfAndRow(item.shelfId, item.row, layout);

                return (
                  <View className="bg-white p-4 rounded-xl mb-3 shadow-xs">
                    <View className="flex-row items-start justify-between">
                      <View className="flex-1 mr-3">
                        <Text className="text-sm font-bold text-slate-900">{item.title}</Text>
                        <Text className="text-xs text-slate-500 mt-0.5">{item.author}</Text>
                        <View className="flex-row items-center mt-2 flex-wrap">
                          <Text className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-mono font-bold mr-2">
                            {item.id}
                          </Text>
                          <Text className="text-[11px] font-semibold text-slate-600">
                            {readableLocation}
                          </Text>
                        </View>

                        {isPendingReturn ? (
                          <View className="mt-2.5 p-2 rounded-lg bg-amber-50 flex-row items-center">
                            <View className="w-2 h-2 rounded-full bg-amber-500 mr-1.5" />
                            <Text className="text-[11px] font-bold text-amber-900">
                              Return Pending Verification at Desk
                            </Text>
                          </View>
                        ) : isBorrowed ? (
                          <View className="mt-2.5 p-2 rounded-lg bg-rose-50">
                            <View className="flex-row items-center">
                              <View className="w-2 h-2 rounded-full bg-rose-500 mr-1.5" />
                              <Text className="text-[11px] font-bold text-rose-800">
                                Borrowed by: {item.currentOwner?.studentName || 'Student'}
                              </Text>
                            </View>
                            <Text className="text-[10px] text-rose-700 mt-0.5 font-mono">
                              Due Date: {item.currentOwner?.dueDate || item.unavailableUntil || 'Return'}
                            </Text>
                          </View>
                        ) : (
                          <View className="flex-row items-center mt-2.5">
                            <View className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5" />
                            <Text className="text-[11px] font-bold text-emerald-700">
                              Available on Shelf
                            </Text>
                          </View>
                        )}
                      </View>

                      <View className="flex-row items-center">
                        <Pressable
                          onPress={() => {
                            setAuditBook(item);
                            setAuditModalVisible(true);
                          }}
                          className="px-2.5 py-1.5 bg-sky-50 rounded-lg mr-1.5"
                        >
                          <Text className="text-xs font-bold text-sky-700">Audit</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => {
                            setSelectedBookForQR(item);
                            setQrModalVisible(true);
                          }}
                          className="px-2.5 py-1.5 bg-slate-100 rounded-lg mr-1.5"
                        >
                          <Text className="text-xs font-semibold text-slate-700">QR</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => handleDeleteBook(item.id)}
                          className="px-2.5 py-1.5 bg-rose-50 rounded-lg"
                        >
                          <Text className="text-xs font-semibold text-rose-700">Del</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              }}
            />
          </View>
        )}

        {/* ========================================================= */}
        {/* TAB 3: RESHELVE (TODAY'S RETURNS + GOOGLE PHOTOS HISTORY) */}
        {/* ========================================================= */}
        {activeTab === 'reshelve' && (
          <View className="flex-1 bg-appBg">
            <View
              style={{ paddingTop: safeTopPadding + 8 }}
              className="px-5 pb-3 flex-row items-center justify-between"
            >
              <Text className="text-xl font-black text-slate-900 tracking-tight">
                Reshelve
              </Text>
              <Pressable
                onPress={() => setShowOlderHistory(!showOlderHistory)}
                style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}
                className="px-3.5 py-1.5 rounded-full bg-white"
              >
                <Text className="text-xs font-bold text-sky-700">
                  {showOlderHistory ? 'Today Only' : 'View Older History'}
                </Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130 }}
              showsVerticalScrollIndicator={false}
            >
              {!showOlderHistory ? (
                <>
                  {pendingReshelve.length > 0 && (
                    <Pressable
                      onPress={() => {
                        setGuidedReshelveOpen(true);
                        setMapModalVisible(true);
                      }}
                      className="bg-sky-600 rounded-xl p-4 mb-4 flex-row items-center justify-between"
                    >
                      <View className="flex-1 pr-3">
                        <Text className="text-sm font-black text-white">
                          Open 3D Reshelve Guide ({pendingReshelve.length})
                        </Text>
                        <Text className="text-xs text-sky-100 mt-0.5">
                          Point bright 3D arrow to each shelf step-by-step
                        </Text>
                      </View>
                      <Cube3DIcon color="#ffffff" />
                    </Pressable>
                  )}

                  {todayReturnsList.length === 0 ? (
                    <View className="py-20 items-center">
                      <Text className="text-sm font-bold text-slate-600">
                        No books returned today
                      </Text>
                      <Text className="text-xs text-slate-400 mt-1 text-center">
                        Tap "View Older History" above to browse past returned books.
                      </Text>
                    </View>
                  ) : (
                    todayReturnsList.map((item) => {
                      const readableLoc = formatShelfAndRow(item.shelfId, item.row, layout);
                      return (
                        <View
                          key={item.id}
                          className="bg-white rounded-xl p-4 mb-2.5 flex-row items-center justify-between shadow-xs"
                        >
                          <View className="flex-1 pr-3">
                            <Text className="text-sm font-bold text-slate-900 leading-5">
                              {item.reshelved
                                ? `Reshelved ${item.bookTitle}`
                                : `Reshelve ${item.bookTitle} to ${readableLoc}`}
                            </Text>
                            <Text className="text-[11px] text-slate-500 mt-0.5">
                              {readableLoc} • {item.bookId}
                            </Text>
                          </View>

                          {!item.reshelved ? (
                            <Pressable
                              onPress={() => handleMarkReshelved(item.id)}
                              hitSlop={10}
                              className="w-10 h-10 rounded-full bg-emerald-50 items-center justify-center"
                            >
                              <CheckMarkIcon color="#16a34a" />
                            </Pressable>
                          ) : (
                            <View className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center">
                              <CheckMarkIcon color="#16a34a" />
                            </View>
                          )}
                        </View>
                      );
                    })
                  )}
                </>
              ) : groupedHistoryDays.length === 0 ? (
                <View className="py-20 items-center">
                  <Text className="text-sm font-bold text-slate-600">No return history yet</Text>
                </View>
              ) : (
                groupedHistoryDays.map((group) => (
                  <View key={group.dayIso} className="mb-5">
                    {/* Google Photos-Style Day ---- Header */}
                    <View className="flex-row items-center mb-2.5 px-1">
                      <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-3">
                        {group.label}
                      </Text>
                      <View className="flex-1 h-[1px] bg-slate-300/70 mr-1" />
                    </View>

                    {group.items.map((item) => {
                      const readableLoc = formatShelfAndRow(item.shelfId, item.row, layout);
                      return (
                        <View
                          key={item.id}
                          className="bg-white rounded-xl p-3.5 mb-2 flex-row items-center justify-between"
                        >
                          <View className="flex-1 pr-2">
                            <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                              {item.bookTitle}
                            </Text>
                            <Text className="text-xs text-slate-500 mt-0.5">
                              {readableLoc} • {item.bookId}
                            </Text>
                          </View>
                          <View className="w-7 h-7 rounded-full bg-emerald-50 items-center justify-center">
                            <CheckMarkIcon color="#16a34a" />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        )}

        {/* ========================================================= */}
        {/* TAB 4: ADMIN PROFILE (NO STATS NUMBERS, NO FAVORITES)     */}
        {/* ========================================================= */}
        {activeTab === 'profile' && (
          <ScrollView
            className="flex-1 bg-appBg"
            contentContainerStyle={{
              paddingTop: safeTopPadding + 8,
              paddingHorizontal: 20,
              paddingBottom: 130
            }}
            showsVerticalScrollIndicator={false}
          >
            <Text className="text-xl font-black text-slate-900 tracking-tight mb-8">
              Profile
            </Text>

            {/* Identity Section */}
            <View className="flex-row items-center mb-8">
              <View className="mr-6">
                <ProfileAvatar size={112} />
              </View>

              <View className="flex-1">
                <Text
                  style={[
                    { fontSize: 26, lineHeight: 32 },
                    Platform.select({
                      android: { fontFamily: 'sans-serif-black', fontWeight: '900' as const },
                      default: { fontWeight: '900' as const }
                    })
                  ]}
                  className="text-slate-900 tracking-tight"
                  numberOfLines={2}
                >
                  {currentAdmin?.name || 'Librarian'}
                </Text>
                <Text className="text-sm font-normal text-slate-400 mt-2" numberOfLines={1}>
                  {currentAdmin?.email || 'librarian@college.edu'}
                </Text>
                <Text className="text-sm font-semibold text-slate-600 mt-1" numberOfLines={1}>
                  {currentAdmin?.department || 'Central Library'} •{' '}
                  {currentAdmin?.studentId || 'STAFF-001'}
                </Text>
              </View>
            </View>

            <View className="mx-5 h-[1px] bg-slate-300/60 my-3" />

            {/* Terms and Conditions & Log Out (No Stats, No Favorites) */}
            <View className="px-4">
              <Pressable
                onPress={() => setTermsModalVisible(true)}
                style={({ pressed }) => [{ opacity: pressed ? 0.65 : 1 }]}
                className="flex-row items-center justify-between py-3.5"
              >
                <View className="flex-row items-center">
                  <TermsDocIcon color="#334155" />
                  <Text className="text-sm font-bold text-slate-800 ml-3">
                    Terms and Conditions
                  </Text>
                </View>
                <ChevronRightIcon color="#64748b" />
              </Pressable>

              <Pressable
                onPress={() => (onSignOut ? onSignOut() : AuthService.signOut())}
                style={({ pressed }) => [{ opacity: pressed ? 0.65 : 1 }]}
                className="flex-row items-center py-3.5"
              >
                <LogoutArrowCircleIcon color="#dc2626" />
                <Text className="text-sm font-bold text-rose-600 ml-3">Log Out</Text>
              </Pressable>
            </View>
          </ScrollView>
        )}
      </View>

      {/* Bottom Floating Nav Bar */}
      <AdminBottomNavBar
        currentTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        pendingCount={pendingReshelve.length}
      />

      {/* ========================================================= */}
      {/* FULL-SCREEN 3D MAP MODAL + GUIDED RESHELVE FLOW           */}
      {/* ========================================================= */}
      <Modal
        visible={mapModalVisible}
        animationType="fade"
        transparent={false}
        onRequestClose={() => setMapModalVisible(false)}
      >
        <View className="flex-1 bg-slate-200 relative">
          <Map3DView
            layout={layout}
            selectedShelfId={selectedShelf?.shelfId || null}
            onSelectShelf={(shelf) => {
              setSelectedShelf(shelf);
              setShelfModalVisible(true);
            }}
            hideLibrarian={true}
            arrowShelfId={guidedReshelveOpen && activeGuideItem ? activeGuideItem.shelfId : null}
          />

          {/* Top-Left '<' Back Button */}
          <View
            style={{ top: safeTopPadding }}
            className="absolute left-4 z-50"
          >
            <Pressable
              onPress={() => {
                setGuidedReshelveOpen(false);
                setMapModalVisible(false);
              }}
              hitSlop={10}
              className="w-9 h-9 rounded-full bg-white/90 items-center justify-center shadow-md"
            >
              <ChevronLeftIcon color="#0f172a" />
            </Pressable>
          </View>

          {/* Bottom Reshelve Prompt Banner (when books wait & guided card is closed) */}
          {pendingReshelve.length > 0 && !guidedReshelveOpen && (
            <View
              style={{ bottom: safeBottomPadding + 8 }}
              className="absolute left-5 right-5 bg-white rounded-xl p-4 shadow-2xl flex-row items-center justify-between"
            >
              <View className="flex-1 pr-3">
                <Text className="text-base font-black text-slate-900">
                  {hasDismissedGuideOnce
                    ? `${pendingReshelve.length} More book${pendingReshelve.length === 1 ? '' : 's'} to reshelve`
                    : 'Reshelve books'}
                </Text>
                <Text className="text-xs text-slate-500 mt-0.5">
                  Tap OK for step-by-step shelf guidance
                </Text>
              </View>

              <Pressable
                onPress={() => setGuidedReshelveOpen(true)}
                className="px-5 py-2.5 bg-sky-600 rounded-lg"
              >
                <Text className="text-xs font-black text-white uppercase tracking-wider">
                  OK
                </Text>
              </Pressable>
            </View>
          )}

          {/* Bottom-Half Guided Reshelve Card */}
          {guidedReshelveOpen && activeGuideItem && (
            <View
              style={{ paddingBottom: safeBottomPadding }}
              className="absolute left-0 right-0 bottom-0 h-[50%] bg-white rounded-t-xl p-6 justify-between shadow-2xl"
            >
              {/* Top-Left Close Button */}
              <View className="flex-row items-center justify-between">
                <Pressable
                  onPress={() => {
                    setGuidedReshelveOpen(false);
                    setHasDismissedGuideOnce(true);
                  }}
                  hitSlop={10}
                  className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center"
                >
                  <CloseXIcon color="#0f172a" />
                </Pressable>
                <Text className="text-xs font-bold text-slate-400">
                  {pendingReshelve.length} remaining
                </Text>
              </View>

              {/* Center High-Visibility Placement Instructions */}
              <View className="flex-1 justify-center items-center px-3">
                <Text
                  className="text-2xl font-black text-slate-900 text-center leading-8"
                  numberOfLines={3}
                >
                  {activeGuideItem.bookTitle}
                </Text>
                <Text className="text-sm font-semibold text-slate-400 my-2">
                  goes to
                </Text>
                <Text className="text-2xl font-black text-sky-700 text-center">
                  {formatShelfAndRow(activeGuideItem.shelfId, activeGuideItem.row, layout)}
                </Text>
              </View>

              {/* Bottom-Right Next Button */}
              <View className="flex-row justify-end">
                <Pressable
                  onPress={() => {
                    handleMarkReshelved(activeGuideItem.id);
                    if (pendingReshelve.length <= 1) {
                      setGuidedReshelveOpen(false);
                      setHasDismissedGuideOnce(false);
                    }
                  }}
                  className="px-7 py-3.5 bg-sky-600 rounded-full shadow-sm active:bg-sky-700"
                >
                  <Text className="text-sm font-black text-white">
                    {pendingReshelve.length <= 1 ? 'Done' : 'Next'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* Interactive Shelf Books Modal (Admin Mode) */}
      <ShelfBooksModal
        visible={shelfModalVisible}
        shelf={selectedShelf}
        books={
          selectedShelf ? books.filter((b) => b.shelfId === selectedShelf.shelfId) : []
        }
        adminMode={true}
        onClose={() => setShelfModalVisible(false)}
        onAddBookToRow={handleOpenAddFromShelfRow}
        onSelectBook={(book) => {
          setAuditBook(book);
          setAuditModalVisible(true);
        }}
        onSelectBookQR={(book) => {
          setSelectedBookForQR(book);
          setQrModalVisible(true);
        }}
      />

      {/* Book Lifetime Audit Trail Modal */}
      <Modal
        visible={auditModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setAuditModalVisible(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <View className="bg-white rounded-t-xl p-6 pb-10 max-h-[85%] shadow-2xl">
            <View className="flex-row justify-between items-center pb-3 border-b border-slate-200">
              <View className="flex-row items-center flex-1 mr-3">
                <View className="w-8 h-8 rounded-lg bg-sky-50 items-center justify-center mr-2">
                  <HistoryIcon color="#0284c7" />
                </View>
                <View className="flex-1">
                  <Text className="text-base font-bold text-slate-900" numberOfLines={1}>
                    {liveAuditBook?.title}
                  </Text>
                  <Text className="text-xs font-mono text-slate-500 font-bold">
                    {liveAuditBook?.id}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => setAuditModalVisible(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-100"
              >
                <Text className="text-xs font-bold text-slate-600">Close</Text>
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} className="mt-4">
              <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Current Custody & Status
              </Text>
              <View className="bg-slate-50 rounded-xl p-4 mb-4">
                {liveAuditBook?.status === 'borrowed' ? (
                  <View>
                    <View className="flex-row items-center mb-1">
                      <View className="w-2.5 h-2.5 rounded-full bg-rose-500 mr-2" />
                      <Text className="text-xs font-bold text-rose-800">
                        Currently Held by Student
                      </Text>
                    </View>
                    <Text className="text-sm font-bold text-slate-900 mt-1">
                      {liveAuditBook.currentOwner?.studentName}
                    </Text>
                    <Text className="text-xs text-slate-500 font-mono mt-0.5">
                      Student ID: {liveAuditBook.currentOwner?.studentId} • Pass:{' '}
                      {liveAuditBook.currentOwner?.loanId}
                    </Text>
                    <Text className="text-xs text-rose-600 font-bold mt-1">
                      Issued: {liveAuditBook.currentOwner?.borrowedDate} • Due:{' '}
                      {liveAuditBook.currentOwner?.dueDate}
                    </Text>
                  </View>
                ) : liveAuditBook?.status === 'return_pending' ? (
                  <View>
                    <View className="flex-row items-center">
                      <View className="w-2.5 h-2.5 rounded-full bg-amber-500 mr-2" />
                      <Text className="text-xs font-bold text-amber-800">
                        Return Pending Desk Verification
                      </Text>
                    </View>
                    <Text className="text-xs text-slate-600 mt-1">
                      Student has initiated return. Awaiting physical inspection at circulation desk.
                    </Text>
                  </View>
                ) : (
                  <View className="flex-row items-center">
                    <View className="w-2.5 h-2.5 rounded-full bg-emerald-500 mr-2" />
                    <Text className="text-xs font-bold text-emerald-800">
                      Available ({formatShelfAndRow(liveAuditBook?.shelfId, liveAuditBook?.row, layout)})
                    </Text>
                  </View>
                )}
              </View>

              {/* Quick Row Rebalance (1-7) */}
              {liveAuditBook && (
                <View className="mb-4">
                  <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Shelf Row Placement
                  </Text>
                  <View className="flex-row items-center justify-between">
                    {[1, 2, 3, 4, 5, 6, 7].map((rNum) => {
                      const isCurrent = liveAuditBook.row === rNum;
                      return (
                        <Pressable
                          key={rNum}
                          onPress={() => handleMoveBookRow(liveAuditBook, rNum)}
                          className={`w-9 h-9 rounded-lg items-center justify-center ${
                            isCurrent ? 'bg-sky-600' : 'bg-slate-100'
                          }`}
                        >
                          <Text
                            className={`text-xs font-bold ${
                              isCurrent ? 'text-white' : 'text-slate-700'
                            }`}
                          >
                            {rNum}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Lifetime Borrower Audit Trail
              </Text>

              {!liveAuditBook?.history || liveAuditBook.history.length === 0 ? (
                <View className="p-6 items-center bg-slate-50 rounded-xl">
                  <Text className="text-xs text-slate-500 font-medium">
                    No past borrowing history recorded for this copy.
                  </Text>
                </View>
              ) : (
                liveAuditBook.history.map((hist, hIdx) => (
                  <View
                    key={`${hist.loanId}-${hIdx}`}
                    className="bg-slate-50 rounded-xl p-3.5 mb-2.5"
                  >
                    <View className="flex-row items-center justify-between pb-1.5 border-b border-slate-200">
                      <Text className="text-xs font-mono font-bold text-sky-800">
                        {hist.loanId}
                      </Text>
                      <Text className="text-[10px] text-slate-400">
                        {hist.returnedDate ? `Returned: ${hist.returnedDate}` : 'In Progress'}
                      </Text>
                    </View>
                    <Text className="text-xs font-bold text-slate-900 mt-1">
                      {hist.studentName} ({hist.studentId})
                    </Text>
                    <Text className="text-[11px] text-slate-500 mt-0.5">
                      Issued: {hist.borrowedDate} • Due: {hist.dueDate}
                    </Text>
                    {hist.returnApprovedBy && (
                      <Text className="text-[10px] text-emerald-700 font-semibold mt-1">
                        Verified by: {hist.returnApprovedBy}
                      </Text>
                    )}
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add Book Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent={true}>
        <View className="flex-1 justify-end bg-black/40">
          <View className="bg-white rounded-t-xl p-6 pb-10 max-h-[90%] shadow-2xl">
            <View className="flex-row justify-between items-center mb-4">
              <Text className="text-lg font-bold text-slate-900">Add New Book to Shelf</Text>
              <Pressable
                onPress={() => setModalVisible(false)}
                className="px-3 py-1 rounded-lg bg-slate-100"
              >
                <Text className="text-slate-600 font-bold text-xs">Close</Text>
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <TextInput
                placeholder="Book Title"
                placeholderTextColor="#94a3b8"
                value={title}
                onChangeText={setTitle}
                className="bg-slate-100 text-slate-900 px-4 py-3 rounded-lg text-sm mb-3"
              />

              <TextInput
                placeholder="Author"
                placeholderTextColor="#94a3b8"
                value={author}
                onChangeText={setAuthor}
                className="bg-slate-100 text-slate-900 px-4 py-3 rounded-lg text-sm mb-3"
              />

              <Text className="text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wide">
                1. Select Category
              </Text>
              <View className="flex-row flex-wrap mb-3">
                {categories.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      setCategory(c.name);
                      setShelfId(c.shelfId);
                    }}
                    className={`px-3 py-1.5 rounded-lg mr-2 mb-2 flex-row items-center ${
                      category === c.name ? 'bg-sky-100' : 'bg-slate-100'
                    }`}
                  >
                    <View
                      className="w-2 h-2 rounded-full mr-2"
                      style={{ backgroundColor: c.color }}
                    />
                    <Text
                      className={`text-xs font-bold ${
                        category === c.name ? 'text-sky-800' : 'text-slate-700'
                      }`}
                    >
                      {c.name}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text className="text-xs font-bold text-slate-600 mb-1.5 uppercase tracking-wide">
                2. Select Shelf
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row mb-4">
                {availableShelvesForCategory.map((sh) => {
                  const targetId = sh.shelfId || sh.id;
                  const isSelected = shelfId === targetId;
                  return (
                    <Pressable
                      key={sh.id}
                      onPress={() => setShelfId(targetId)}
                      className={`px-3.5 py-2.5 rounded-lg mr-2 ${
                        isSelected ? 'bg-sky-100' : 'bg-slate-100'
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          isSelected ? 'text-sky-800' : 'text-slate-700'
                        }`}
                      >
                        {sh.title || sh.aisle || targetId}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View className="flex-row mb-6">
                <View className="flex-1 mr-2">
                  <Text className="text-xs font-bold text-slate-600 mb-1 uppercase tracking-wide">
                    Assigned Shelf
                  </Text>
                  <View className="bg-slate-100 px-3 py-3 rounded-lg">
                    <Text className="text-xs text-sky-800 font-bold">
                      {getReadableShelfName(shelfId, layout)}
                    </Text>
                  </View>
                </View>
                <View className="flex-1">
                  <Text className="text-xs font-bold text-slate-600 mb-1 uppercase tracking-wide">
                    Row Number (1-7)
                  </Text>
                  <TextInput
                    value={row}
                    onChangeText={setRow}
                    keyboardType="numeric"
                    className="bg-slate-100 text-slate-900 px-3 py-3 rounded-lg text-xs"
                  />
                </View>
              </View>

              <Pressable
                onPress={handleSaveBook}
                className="w-full py-3.5 bg-slate-900 rounded-lg items-center"
              >
                <Text className="text-sm font-bold text-white">Save Book & Assign QR</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Terms and Conditions Modal */}
      <Modal
        visible={termsModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setTermsModalVisible(false)}
      >
        <Pressable
          onPress={() => setTermsModalVisible(false)}
          className="flex-1 bg-slate-900/50 items-center justify-center px-5"
        >
          <Pressable onPress={(e) => e.stopPropagation()} className="w-full max-w-md">
            <View className="mb-3 items-start">
              <Pressable
                onPress={() => setTermsModalVisible(false)}
                className="w-9 h-9 rounded-full bg-slate-400/40 items-center justify-center"
              >
                <CloseXIcon color="#ffffff" />
              </Pressable>
            </View>
            <View className="bg-white rounded-xl p-5 shadow-2xl">
              <Text className="text-lg font-black text-slate-900 mb-3">
                Staff Circulation Policy
              </Text>
              <Text className="text-xs text-slate-600 leading-5 mb-2">
                1. Verify physical copy ID and condition before approving student borrow or return requests.
              </Text>
              <Text className="text-xs text-slate-600 leading-5 mb-2">
                2. Confirm reshelving checkpoints once returned copies are placed back on their assigned shelf and row.
              </Text>
              <Text className="text-xs text-slate-600 leading-5">
                3. Keep QR sticker labels clear and legible for student self-checkout scanning.
              </Text>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <QRCodeModal
        visible={qrModalVisible}
        book={selectedBookForQR}
        onClose={() => setQrModalVisible(false)}
      />
    </View>
  );
};
