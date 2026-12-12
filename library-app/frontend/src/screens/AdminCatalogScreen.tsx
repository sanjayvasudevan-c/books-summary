import React, { useState, useMemo } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthService } from '../services/authService';
import { QRCodeModal } from '../components/QRCodeModal';
import { Map3DView } from '../components/Map3DView';
import { ShelfBooksModal } from '../components/ShelfBooksModal';
import { AddBookModal } from '../components/admin/AddBookModal';
import { BookAuditTrailModal } from '../components/admin/BookAuditTrailModal';
import { TermsModal } from '../components/admin/TermsModal';
import { AdminBottomNavBar, AdminNavTab } from '../components/BottomNavBar';
import { formatShelfAndRow, getReadableShelfName } from '../utils/shelfUtils';
import { formatDisplayDate } from '../utils/dateUtils';
import { Book, ShelfItem } from '../types';
import { useAdminData } from './admin/useAdminData';
import { GuidedReshelveModal } from './admin/GuidedReshelveModal';
import { ReshelveTab } from './admin/ReshelveTab';
import { getTodayIso, toIsoDay } from './admin/reshelveStorage';
import {
  HistoryIcon,
  CheckMarkIcon,
  Cube3DIcon,
  ChevronLeftIcon,
  ProfileAvatar,
  TermsDocIcon,
  ChevronRightIcon,
  LogoutArrowCircleIcon,
  CloseXIcon
} from '../components/icons/AdminIcons';

interface AdminCatalogScreenProps {
  onBack?: () => void;
  onSignOut?: () => void;
}

export const AdminCatalogScreen: React.FC<AdminCatalogScreenProps> = ({ onSignOut }) => {
  const insets = useSafeAreaInsets();
  const {
    books,
    categories,
    layout,
    pendingBorrows,
    pendingReturns,
    reshelveQueue,
    busyRequestId,
    actionError,
    dismissActionError,
    reload: loadCatalog,
    approveBorrow: handleApproveBorrow,
    declineBorrow: handleDeclineBorrow,
    confirmReturn: handleConfirmReturn,
    declineReturn: handleDeclineReturn,
    markReshelved: handleMarkReshelved,
    addBook,
    deleteBook: handleDeleteBook,
    moveBookRow: handleMoveBookRow
  } = useAdminData();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<AdminNavTab>('home');

  // Full-screen 3D map modal & guided reshelve state
  const [mapModalVisible, setMapModalVisible] = useState(false);
  const [guidedReshelveOpen, setGuidedReshelveOpen] = useState(false);
  const [hasDismissedGuideOnce, setHasDismissedGuideOnce] = useState(false);

  const [selectedShelf, setSelectedShelf] = useState<ShelfItem | null>(null);
  const [shelfModalVisible, setShelfModalVisible] = useState(false);

  const [showOlderHistory, setShowOlderHistory] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [selectedBookForQR, setSelectedBookForQR] = useState<Book | null>(null);
  const [termsModalVisible, setTermsModalVisible] = useState(false);

  // Book Audit History Modal
  const [auditModalVisible, setAuditModalVisible] = useState(false);
  const [auditBook, setAuditBook] = useState<Book | null>(null);

  // Optional pre-fill for the Add Book modal (set when opened from a shelf row)
  const [addBookInitial, setAddBookInitial] = useState<{
    category?: string;
    shelfId: string;
    row: string;
  } | null>(null);

  const handleSaveBook = async (input: {
    title: string;
    author: string;
    category: string;
    shelfId: string;
    row: number;
  }) => {
    const newBook = await addBook(input);

    setModalVisible(false);
    await loadCatalog();

    setSelectedBookForQR(newBook);
    setQrModalVisible(true);
  };

  const handleOpenAddFromShelfRow = (shelf: ShelfItem, rowNum: number) => {
    setAddBookInitial({
      category: shelf.category || 'Computer Science',
      shelfId: shelf.shelfId || shelf.id,
      row: String(rowNum)
    });
    setShelfModalVisible(false);
    setModalVisible(true);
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
                <Pressable onPress={dismissActionError}>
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
          <ReshelveTab
            safeTopPadding={safeTopPadding}
            layout={layout}
            books={books}
            reshelveQueue={reshelveQueue}
            pendingReshelve={pendingReshelve}
            showOlderHistory={showOlderHistory}
            onToggleOlderHistory={() => setShowOlderHistory(!showOlderHistory)}
            onOpenGuide={() => {
              setGuidedReshelveOpen(true);
              setMapModalVisible(true);
            }}
            onMarkReshelved={handleMarkReshelved}
          />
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
      <GuidedReshelveModal
        visible={mapModalVisible}
        onRequestClose={() => setMapModalVisible(false)}
        layout={layout}
        selectedShelfId={selectedShelf?.shelfId || null}
        onSelectShelf={(shelf) => {
          setSelectedShelf(shelf);
          setShelfModalVisible(true);
        }}
        safeTopPadding={safeTopPadding}
        safeBottomPadding={safeBottomPadding}
        guidedReshelveOpen={guidedReshelveOpen}
        hasDismissedGuideOnce={hasDismissedGuideOnce}
        pendingReshelve={pendingReshelve}
        activeGuideItem={activeGuideItem}
        onBack={() => {
          setGuidedReshelveOpen(false);
          setMapModalVisible(false);
        }}
        onStartGuide={() => setGuidedReshelveOpen(true)}
        onDismissGuide={() => {
          setGuidedReshelveOpen(false);
          setHasDismissedGuideOnce(true);
        }}
        onMarkReshelved={handleMarkReshelved}
        onGuideComplete={() => {
          setGuidedReshelveOpen(false);
          setHasDismissedGuideOnce(false);
        }}
      />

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

      <BookAuditTrailModal
        visible={auditModalVisible}
        book={liveAuditBook}
        layout={layout}
        onClose={() => setAuditModalVisible(false)}
        onMoveRow={handleMoveBookRow}
      />

      <AddBookModal
        visible={modalVisible}
        categories={categories}
        layout={layout}
        initial={addBookInitial}
        onClose={() => setModalVisible(false)}
        onSave={handleSaveBook}
      />

      <TermsModal visible={termsModalVisible} onClose={() => setTermsModalVisible(false)} />

      <QRCodeModal
        visible={qrModalVisible}
        book={selectedBookForQR}
        onClose={() => setQrModalVisible(false)}
      />
    </View>
  );
};
