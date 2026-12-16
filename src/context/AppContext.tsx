import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import {
  ensureUserE2EEKeyPair,
  encryptOrderText,
  decryptOrderText,
  fetchUserPublicKey,
  isEncryptedPayload,
  orderE2EEContext,
} from '@/lib/e2ee';
import type {
  Product, Conversation, NotificationItem, Post, User, WantedRequest, Offer,
  BlockedUser, TransactionStatus, Comment,
  Startup, Listing, Order, Quote, OrderNote, Review, OrderStatus,
  StartupLookingFor, LookingForResponse, AccountType,
  StartupPaymentDetails, ServicePackage, SellerLedgerEntry,
} from '@/data/types';
import {
  mockStudents, mockStartups, mockProducts, mockServices, mockOrders, mockReviews, mockOrderNotes,
  mockLookingForRequests, mockLookingForResponses,
} from '@/data/mockData';

// ─── DB row types (raw from Supabase) ───
interface ProfileRow {
  id: string;
  name: string;
  username: string;
  email: string;
  avatar: string;
  bio: string;
  location: string;
  campus: string;
  verified: boolean;
  verification_status: string;
  role: string;
  course: string | null;
  year_of_study: string | null;
  interests: string[] | null;
  skills: string[] | null;
  follower_count: number;
  following_count: number;
  listing_count: number;
  rating: number;
  review_count: number;
  created_at: string;
}

interface ListingRow {
  id: string;
  seller_id: string;
  type: string;
  owner_type: string;
  startup_id: string | null;
  title: string;
  description: string;
  category: string;
  condition: string | null;
  status: string;
  transaction_status?: string;
  price_type: string;
  base_price: number;
  delivery_days: number | null;
  images: string[] | null;
  location: string;
  campus: string;
  quantity?: number;
  tags?: string[] | null;
  rating: number;
  review_count: number;
  views: number;
  created_at: string;
  updated_at: string;
}

interface ConversationRow {
  id: string;
  participant1_id: string;
  participant2_id: string;
  product_id: string | null;
  product_title: string | null;
  product_image: string | null;
  last_message_at: string;
  created_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  text: string;
  read: boolean;
  created_at: string;
}

interface PostRow {
  id: string;
  author_id: string;
  image: string;
  caption: string;
  type: string;
  product_id: string | null;
  likes_count: number;
  comments_count: number;
  shares: number;
  created_at: string;
}

interface CommentRow {
  id: string;
  post_id: string;
  author_id: string;
  text: string;
  created_at: string;
}

interface QuoteRow {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  amount: number;
  status: string;
  counter_amount: number | null;
  message: string | null;
  created_at: string;
}

interface WantedRow {
  id: string;
  requester_id: string;
  title: string;
  description: string;
  category: string;
  budget_min: number | null;
  budget_max: number | null;
  location: string | null;
  campus: string | null;
  expiry_date: string | null;
  status: string;
  created_at: string;
}

interface NotificationRow {
  id: string;
  user_id: string;
  type: string;
  title: string;
  description: string;
  actor_id: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
}

interface BlockedRow {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}

interface FollowRow {
  id: string;
  follower_id: string;
  followee_id: string;
  created_at: string;
}

interface FavProductRow {
  id: string;
  user_id: string;
  product_id: string;
  created_at: string;
}

interface FavSellerRow {
  id: string;
  user_id: string;
  seller_id: string;
  created_at: string;
}

interface SavedPostRow {
  id: string;
  user_id: string;
  post_id: string;
  created_at: string;
}

// ─── Mappers (DB row → frontend type) ───
function mapProfile(r: ProfileRow): User {
  return {
    id: r.id,
    name: r.name,
    username: r.username,
    avatar: r.avatar,
    bio: r.bio,
    location: r.location,
    campus: r.campus,
    verified: r.verified,
    verificationStatus: r.verification_status as User['verificationStatus'],
    role: r.role as User['role'],
    followers: r.follower_count,
    following: r.following_count,
    joinedDate: r.created_at.split('T')[0],
    rating: Number(r.rating),
    reviewCount: r.review_count,
    listingCount: r.listing_count,
    course: r.course ?? undefined,
    yearOfStudy: r.year_of_study ?? undefined,
    interests: r.interests ?? undefined,
    skills: r.skills ?? undefined,
  };
}

function mapListingToProduct(
  r: ListingRow,
  seller?: { name: string; avatar: string; verified: boolean },
): Product {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    price: Number(r.base_price) || 0,
    category: r.category as Product['category'],
    condition: (r.condition || 'New') as Product['condition'],
    listingType: (r.type === 'service' ? 'service' : 'product') as Product['listingType'],
    listingStatus: (r.status === 'featured' ? 'published' : r.status === 'live' ? 'published' : r.status) as Product['listingStatus'],
    transactionStatus: (r.transaction_status || 'available') as Product['transactionStatus'],
    images: r.images ?? [],
    location: r.location,
    campus: r.campus,
    sellerId: r.seller_id,
    sellerName: seller?.name ?? '',
    sellerAvatar: seller?.avatar ?? '',
    sellerVerified: seller?.verified ?? false,
    rating: Number(r.rating) || 0,
    reviewCount: Number(r.review_count) || 0,
    postedDate: r.created_at,
    quantity: r.quantity ?? 1,
    tags: r.tags ?? [],
    views: r.views ?? 0,
    favourites: 0,
    featured: r.status === 'featured',
  };
}

// ─── Context interface ───
interface AppState {
  isAuthed: boolean;
  authLoading: boolean;
  currentUser: User | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, name: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  deleteAccount: () => Promise<{ error: string | null }>;
  updateProfile: (updates: Partial<User>) => Promise<{ error: string | null }>;

  verificationStatus: 'none' | 'required' | 'pending' | 'verified' | 'failed' | 'expired';
  submitVerification: (data: { studentType: 'school' | 'college'; campus: string; documentFile?: File }) => Promise<{ error: string | null }>;

  products: Product[];
  addProduct: (product: Omit<Product, 'id' | 'postedDate'>) => Promise<{ error: string | null; id?: string }>;
  updateProductTransactionStatus: (productId: string, status: TransactionStatus) => Promise<void>;
  deleteProduct: (productId: string) => Promise<{ error: string | null }>;

  wantedRequests: WantedRequest[];
  addWantedRequest: (req: Omit<WantedRequest, 'id' | 'date'>) => Promise<{ error: string | null }>;
  deleteWantedRequest: (id: string) => Promise<{ error: string | null }>;

  offers: Offer[];
  makeOffer: (offer: Omit<Offer, 'id' | 'date' | 'status'>) => Promise<{ error: string | null }>;
  respondToOffer: (offerId: string, status: 'accepted' | 'rejected' | 'countered', counterAmount?: number) => Promise<{ error: string | null }>;

  blockedUsers: BlockedUser[];
  blockUser: (userId: string) => Promise<{ error: string | null }>;
  unblockUser: (userId: string) => Promise<{ error: string | null }>;

  favouriteProducts: string[];
  favouriteSellers: string[];
  savedPosts: string[];
  toggleProductFavourite: (id: string) => Promise<void>;
  toggleSellerFavourite: (id: string) => Promise<void>;
  togglePostSave: (id: string) => Promise<void>;

  following: string[];
  toggleFollow: (id: string) => Promise<void>;

  conversations: Conversation[];
  sendMessage: (conversationId: string, text: string) => Promise<{ error: string | null }>;
  startConversation: (sellerId: string, productId?: string) => Promise<string | null>;

  notifications: NotificationItem[];
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  unreadNotificationCount: number;

  posts: Post[];
  togglePostLike: (id: string) => Promise<void>;
  addComment: (postId: string, text: string) => Promise<{ error: string | null }>;

  // Campus marketplace entities
  startups: Startup[];
  services: Listing[];
  listings: Listing[];
  orders: Order[];
  sellerLedger: SellerLedgerEntry[];
  quotes: Quote[];
  orderNotes: OrderNote[];
  reviews: Review[];
  // Startup Looking For system
  lookingForRequests: StartupLookingFor[];
  lookingForResponses: LookingForResponse[];
  addLookingForRequest: (req: Partial<StartupLookingFor>) => Promise<{ error: string | null; id?: string }>;
  updateLookingForRequest: (id: string, updates: Partial<StartupLookingFor>) => Promise<void>;
  deleteLookingForRequest: (id: string) => Promise<void>;
  addLookingForResponse: (res: Partial<LookingForResponse>) => Promise<{ error: string | null; id?: string }>;
  updateLookingForResponseStatus: (id: string, status: LookingForResponse['status']) => Promise<void>;
  getStartupBySlug: (slug: string) => Startup | undefined;
  getListingById: (id: string) => Listing | undefined;
  addListing: (listing: Partial<Listing>) => Promise<{ error: string | null; id?: string }>;
  updateListingStatus: (id: string, status: 'draft' | 'live' | 'featured' | 'paused') => Promise<void>;
  toggleListingAvailability: (id: string, acceptingOrders: boolean) => Promise<{ error: string | null }>;
  updateListingCapacity: (id: string, newQuantity: number, trackCapacity?: boolean) => Promise<{ error: string | null }>;
  deleteListing: (id: string) => Promise<void>;
  createOrder: (order: Partial<Order>) => Promise<{ error: string | null; id?: string }>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  delayOrder: (orderId: string, newDeliveryAt: string, reason: string) => Promise<{ error: string | null; apologyNote?: string }>;
  cancelOrder: (orderId: string, reason: string) => Promise<{ error: string | null; refundStatus?: string; apologyNote?: string }>;
  openDispute: (orderId: string, reason: string) => Promise<{ error: string | null; disputeId?: string }>;
  addOrderNote: (note: Partial<OrderNote>) => Promise<{ error: string | null; id?: string }>;
  refreshOrders: () => Promise<void>;
  addReview: (review: Partial<Review>) => Promise<{ error: string | null; id?: string }>;
  createStartup: (startup: Partial<Startup>) => Promise<{ error: string | null; startup?: Startup }>;
  updateStartupPaymentDetails: (startupId: string, paymentDetails: StartupPaymentDetails) => Promise<void>;
  registerCampusUser: (params: {
    name: string;
    email: string;
    password?: string;
    accountType: AccountType;
    college: string;
    department?: string;
    year?: string;
    contactWhatsapp?: string;
    contactEmail?: string;
    contactInstagram?: string;
    showContact?: boolean;
    isVerified?: boolean;
    startupData?: Partial<Startup>;
  }) => Promise<{ error: string | null; user?: User }>;

  loginAsDemoFounder: () => void;

  // helpers
  getProfileById: (id: string) => Promise<User | null>;
  fetchProfilesByIds: (ids: string[]) => Promise<User[]>;
  searchProfiles: (query: string) => Promise<User[]>;
  fetchCreators: (limit?: number) => Promise<User[]>;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  // Never fake auth or cache authoritative prices/items in localStorage — always verify against server
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthed, setIsAuthed] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [verificationStatus, setVerificationStatus] = useState<'none' | 'required' | 'pending' | 'verified' | 'failed' | 'expired'>('none');

  const [listings, setListings] = useState<Listing[]>([]);
  const [services, setServices] = useState<Listing[]>([]);
  const [startups, setStartups] = useState<Startup[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [sellerLedger, setSellerLedger] = useState<SellerLedgerEntry[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [orderNotes, setOrderNotes] = useState<OrderNote[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [lookingForRequests, setLookingForRequests] = useState<StartupLookingFor[]>([]);
  const [lookingForResponses, setLookingForResponses] = useState<LookingForResponse[]>([]);

  const [products, setProducts] = useState<Product[]>(() =>
    mockProducts.map(l => ({
      id: l.id,
      title: l.title,
      description: l.description,
      price: l.basePrice,
      category: l.category as Product['category'],
      condition: (l.condition || 'New') as Product['condition'],
      listingType: 'product',
      listingStatus: 'published',
      transactionStatus: 'available',
      images: l.images,
      location: l.location,
      campus: l.campus || 'Campus',
      sellerId: l.sellerId,
      sellerName: l.seller?.name || '',
      sellerAvatar: l.seller?.avatar || '',
      sellerVerified: l.seller?.isVerified || false,
      rating: l.rating ?? 0,
      reviewCount: l.reviewCount ?? 0,
      postedDate: l.createdAt,
      quantity: 1,
      tags: [l.category, l.ownerType || 'profile'],
      views: l.views ?? 0,
      favourites: 0,
      featured: l.status === 'featured',
    }))
  );
  const [wantedRequests, setWantedRequests] = useState<WantedRequest[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [favouriteProducts, setFavouriteProducts] = useState<string[]>([]);
  const [favouriteSellers, setFavouriteSellers] = useState<string[]>([]);
  const [savedPosts, setSavedPosts] = useState<string[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);

  // ─── Profile cache for mapping products/posts ───
  const [profileCache, setProfileCache] = useState<Record<string, { name: string; avatar: string; verified: boolean }>>({});

  const fetchProfile = useCallback(async (id: string): Promise<{ name: string; avatar: string; verified: boolean } | null> => {
    if (profileCache[id]) return profileCache[id];
    const { data, error } = await supabase
      .from('profiles')
      .select('name, avatar, verified')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return null;
    const entry = { name: data.name, avatar: data.avatar, verified: data.verified };
    setProfileCache(prev => ({ ...prev, [id]: entry }));
    return entry;
  }, [profileCache]);

  const getProfileById = useCallback(async (id: string): Promise<User | null> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return null;
    return mapProfile(data as ProfileRow);
  }, []);

  const fetchProfilesByIds = useCallback(async (ids: string[]): Promise<User[]> => {
    if (ids.length === 0) return [];
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .in('id', ids);
    if (error || !data) return [];
    return data.map((r: ProfileRow) => mapProfile(r));
  }, []);

  const searchProfiles = useCallback(async (query: string): Promise<User[]> => {
    if (!query.trim()) return [];
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .or(`name.ilike.%${query}%,username.ilike.%${query}%,bio.ilike.%${query}%`)
      .limit(20);
    if (error || !data) return [];
    return data.map((r: ProfileRow) => mapProfile(r));
  }, []);

  const fetchCreators = useCallback(async (limit = 6): Promise<User[]> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('follower_count', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    let creators = data.map((r: ProfileRow) => mapProfile(r));
    if (currentUser) {
      creators = creators.filter(u => u.id !== currentUser.id);
    }
    return creators;
  }, [currentUser]);

  // ─── Load public data (products, wanted, posts) ───
  const loadPublicData = useCallback(async () => {
    // Products from consolidated listings table
    const { data: productRows } = await supabase
      .from('listings')
      .select('*')
      .eq('type', 'product')
      .order('created_at', { ascending: false });
    if (productRows) {
      const sellerIds = [...new Set(productRows.map((r: ListingRow) => r.seller_id))];
      const { data: sellers } = await supabase
        .from('profiles')
        .select('id, name, avatar, verified')
        .in('id', sellerIds);
      const sellerMap: Record<string, { name: string; avatar: string; verified: boolean }> = {};
      for (const s of sellers ?? []) {
        sellerMap[s.id] = { name: s.name, avatar: s.avatar, verified: s.verified };
      }
      setProfileCache(prev => ({ ...prev, ...sellerMap }));
      setProducts(productRows.map((r: ListingRow) => mapListingToProduct(r, sellerMap[r.seller_id])));
    }

    // Wanted requests
    const { data: wantedRows } = await supabase
      .from('wanted_requests')
      .select('*')
      .eq('status', 'active')
      .order('created_at', { ascending: false });
    if (wantedRows) {
      const reqIds = [...new Set(wantedRows.map((r: WantedRow) => r.requester_id))];
      const { data: reqProfiles } = await supabase
        .from('profiles')
        .select('id, name, avatar, verified')
        .in('id', reqIds);
      const reqMap: Record<string, { name: string; avatar: string; verified: boolean }> = {};
      for (const s of reqProfiles ?? []) {
        reqMap[s.id] = { name: s.name, avatar: s.avatar, verified: s.verified };
      }
      setWantedRequests(wantedRows.map((r: WantedRow) => {
        const p = reqMap[r.requester_id];
        return {
          id: r.id,
          title: r.title,
          description: r.description,
          category: r.category as WantedRequest['category'],
          budgetMin: r.budget_min ?? undefined,
          budgetMax: r.budget_max ?? undefined,
          location: r.location ?? undefined,
          campus: r.campus ?? undefined,
          requesterId: r.requester_id,
          requesterName: p?.name ?? '',
          requesterAvatar: p?.avatar ?? '',
          requesterVerified: p?.verified ?? false,
          date: r.created_at,
          expiryDate: r.expiry_date ?? '',
          status: r.status as WantedRequest['status'],
        };
      }));
    }

    // Posts
    const { data: postRows } = await supabase
      .from('posts')
      .select('*')
      .order('created_at', { ascending: false });
    if (postRows) {
      const authorIds = [...new Set(postRows.map((r: PostRow) => r.author_id))];
      const { data: authors } = await supabase
        .from('profiles')
        .select('id, name, avatar, verified')
        .in('id', authorIds);
      const authorMap: Record<string, { name: string; avatar: string; verified: boolean }> = {};
      for (const a of authors ?? []) {
        authorMap[a.id] = { name: a.name, avatar: a.avatar, verified: a.verified };
      }
      // Fetch comments for all posts
      const postIds = postRows.map((r: PostRow) => r.id);
      const { data: commentRows } = await supabase
        .from('comments')
        .select('*')
        .in('post_id', postIds)
        .order('created_at', { ascending: true });
      const commentsByPost: Record<string, Comment[]> = {};
      for (const c of commentRows ?? []) {
        const cr = c as CommentRow;
        const author = authorMap[cr.author_id];
        if (!commentsByPost[cr.post_id]) commentsByPost[cr.post_id] = [];
        commentsByPost[cr.post_id].push({
          id: cr.id,
          authorId: cr.author_id,
          authorName: author?.name ?? '',
          authorAvatar: author?.avatar ?? '',
          text: cr.text,
          date: cr.created_at,
        });
      }
      // Fetch user's liked posts
      if (currentUser) {
        const { data: likedRows } = await supabase
          .from('post_likes')
          .select('post_id')
          .eq('user_id', currentUser.id);
        setLikedPostIds((likedRows ?? []).map((l: { post_id: string }) => l.post_id));
        // Fetch saved posts
        const { data: savedRows } = await supabase
          .from('saved_posts')
          .select('post_id')
          .eq('user_id', currentUser.id);
        setSavedPosts((savedRows ?? []).map((s: { post_id: string }) => s.post_id));
      }
      setPosts(postRows.map((r: PostRow) => {
        const a = authorMap[r.author_id];
        return {
          id: r.id,
          authorId: r.author_id,
          authorName: a?.name ?? '',
          authorAvatar: a?.avatar ?? '',
          authorVerified: a?.verified ?? false,
          image: r.image,
          caption: r.caption,
          type: r.type as Post['type'],
          likes: r.likes_count,
          comments: commentsByPost[r.id] ?? [],
          shares: r.shares,
          saved: false,
          liked: false,
          date: r.created_at,
          productId: r.product_id ?? undefined,
        };
      }));
    }

    // Load Startups from Supabase
    let loadedStartupsMap: Record<string, Startup> = {};
    try {
      const { data: startupRows } = await supabase
        .from('startups')
        .select('*')
        .order('created_at', { ascending: false });
      if (startupRows && startupRows.length > 0) {
        const loadedStartups: Startup[] = startupRows.map(r => ({
          id: r.id,
          ownerId: r.owner_id,
          name: r.name,
          slug: r.slug,
          logoUrl: r.logo_url || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=compress&cs=tinysrgb&w=300',
          coverUrl: r.cover_url || 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=compress&cs=tinysrgb&w=1200',
          tagline: r.tagline || '',
          description: r.description || '',
          category: r.category || 'Development',
          college: r.college || 'Campus University',
          teamSize: Number(r.team_size) || 1,
          website: r.website || '',
          socialLinks: r.social_links || {},
          contactWhatsapp: r.contact_whatsapp,
          contactEmail: r.contact_email,
          contactInstagram: r.contact_instagram,
          showContact: r.show_contact ?? true,
          isVerified: r.is_verified ?? false,
          rating: Number(r.rating) || 5.0,
          reviewCount: Number(r.review_count) || 0,
          createdAt: r.created_at,
        }));
        loadedStartupsMap = Object.fromEntries(loadedStartups.map(s => [s.id, s]));
        setStartups(loadedStartups);
      }
    } catch (e) {
      console.warn('Could not query startups from Supabase', e);
    }

    // Load Services from Supabase
    try {
      const { data: listingRows } = await supabase
        .from('listings')
        .select('*')
        .eq('type', 'service')
        .order('created_at', { ascending: false });
      if (listingRows && listingRows.length > 0) {
        const listingIds = listingRows.map(l => l.id);
        const sellerIds = [...new Set(listingRows.map(l => l.seller_id).filter(Boolean))];

        const [{ data: pkgRows }, { data: sellerProfiles }] = await Promise.all([
          supabase.from('service_packages').select('*').in('listing_id', listingIds),
          sellerIds.length > 0
            ? supabase
                .from('profiles')
                .select('id, name, avatar, department, college, account_type, is_verified, verified, contact_whatsapp, contact_email, contact_instagram, show_contact')
                .in('id', sellerIds)
            : Promise.resolve({ data: [] as any[] }),
        ]);

        const pkgMap: Record<string, ServicePackage[]> = {};
        for (const p of pkgRows ?? []) {
          if (!pkgMap[p.listing_id]) pkgMap[p.listing_id] = [];
          pkgMap[p.listing_id].push({
            id: p.id,
            listingId: p.listing_id,
            tier: p.tier as any,
            title: p.title,
            price: Number(p.price) || 0,
            deliveryDays: Number(p.delivery_days) || 3,
            revisions: Number(p.revisions) || 1,
            features: p.features || [],
          });
        }

        const sellerProfileMap: Record<string, Listing['seller']> = {};
        for (const sp of sellerProfiles ?? []) {
          sellerProfileMap[sp.id] = {
            id: sp.id,
            name: sp.name,
            avatar: sp.avatar,
            department: sp.department,
            college: sp.college,
            accountType: (sp.account_type as any) || 'student',
            isVerified: Boolean(sp.is_verified || sp.verified),
            contactWhatsapp: sp.contact_whatsapp,
            contactEmail: sp.contact_email,
            contactInstagram: sp.contact_instagram,
            showContact: sp.show_contact ?? true,
          };
        }

        const loadedServices: Listing[] = listingRows.map(r => ({
          id: r.id,
          sellerId: r.seller_id,
          type: 'service',
          ownerType: r.owner_type === 'startup' ? 'startup' : 'profile',
          startupId: r.startup_id,
          startup: r.startup_id ? loadedStartupsMap[r.startup_id] : undefined,
          seller: sellerProfileMap[r.seller_id],
          title: r.title,
          description: r.description,
          category: r.category,
          condition: 'N/A',
          status: (r.status as any) || 'live',
          acceptingOrders: r.accepting_orders ?? true,
          transactionStatus: (r.transaction_status as any) || 'available',
          quantity: typeof r.quantity === 'number' ? r.quantity : 1,
          reservedQuantity: typeof r.reserved_quantity === 'number' ? r.reserved_quantity : 0,
          trackCapacity: r.track_capacity ?? true,
          autoClosedOutOfStock: r.auto_closed_out_of_stock ?? false,
          priceType: (r.price_type as any) || 'starting_at',
          basePrice: Number(r.base_price) || 0,
          deliveryDays: Number(r.delivery_days) || 3,
          images: r.images || [],
          location: r.location || '',
          campus: r.campus || '',
          rating: Number(r.rating) || 5.0,
          reviewCount: Number(r.review_count) || 0,
          views: Number(r.views) || 0,
          acceptCustomQuotes: r.accept_custom_quotes ?? true,
          packages: pkgMap[r.id] || [],
          createdAt: r.created_at,
        }));
        setListings(loadedServices);
        setServices(loadedServices);
      } else {
        setListings([]);
        setServices([]);
      }
    } catch (e) {
      console.warn('Could not query services from Supabase', e);
    }

    // Load Looking For requests from Supabase
    try {
      const { data: lfRows } = await supabase
        .from('startup_looking_for')
        .select('*')
        .order('created_at', { ascending: false });
      if (lfRows && lfRows.length > 0) {
        const loadedLf: StartupLookingFor[] = lfRows.map(r => ({
          id: r.id,
          startupId: r.startup_id,
          startupName: r.startup_name,
          startupSlug: r.startup_slug,
          startupLogo: r.startup_logo,
          startupCollege: r.startup_college,
          startupCategory: r.startup_category,
          isStartupVerified: r.is_startup_verified ?? true,
          type: r.type as any,
          title: r.title,
          description: r.description,
          skillsNeeded: r.skills_needed || [],
          compensationType: r.compensation_type as any,
          compensationDetails: r.compensation_details,
          timeCommitment: r.time_commitment || 'Flexible',
          locationType: r.location_type as any,
          campus: r.campus,
          status: r.status as any,
          createdAt: r.created_at,
          responseCount: Number(r.response_count) || 0,
          contactWhatsapp: r.contact_whatsapp,
          contactEmail: r.contact_email,
          contactInstagram: r.contact_instagram,
          showContact: r.show_contact ?? true,
        }));
        setLookingForRequests(loadedLf);
      }
    } catch (e) {
      console.warn('Could not query looking for from Supabase', e);
    }
  }, [currentUser]);

  // ─── Load orders, notes (with E2EE decryption), and payment records ───
  const loadOrdersForUser = useCallback(async (userId: string) => {
    const { data: orderRows } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (!orderRows || orderRows.length === 0) {
      setOrders([]);
      setOrderNotes([]);
      return;
    }

    const orderIds = orderRows.map((o: { id: string }) => o.id);
    const participantIds = [
      ...new Set(orderRows.flatMap((o: { buyer_id: string; seller_id: string }) => [o.buyer_id, o.seller_id])),
    ];
    const listingIds = [
      ...new Set(orderRows.map((o: { listing_id: string | null }) => o.listing_id).filter(Boolean) as string[]),
    ];

    const [
      { data: participantProfiles },
      { data: noteRows },
      { data: paymentRows },
      { data: listingRows },
    ] = await Promise.all([
      supabase.from('profiles').select('id, name, avatar, e2ee_public_key').in('id', participantIds),
      supabase.from('order_notes').select('*').in('order_id', orderIds).order('created_at', { ascending: true }),
      supabase.from('payment_records').select('order_id, gateway_provider, gateway_order_id, gateway_payment_id, method, status, created_at').in('order_id', orderIds).order('created_at', { ascending: false }),
      listingIds.length > 0
        ? supabase.from('listings').select('id, title, images, type').in('id', listingIds)
        : Promise.resolve({ data: [] as { id: string; title: string; images: string[]; type: string }[] }),
    ]);

    const profileMap: Record<string, { name: string; avatar: string; pubKey: JsonWebKey | null }> = {};
    for (const p of participantProfiles ?? []) {
      profileMap[p.id] = {
        name: p.name,
        avatar: p.avatar,
        pubKey: (p.e2ee_public_key as JsonWebKey | null) ?? null,
      };
    }

    const listingMap: Record<string, { title: string; image?: string; type?: 'product' | 'service' }> = {};
    for (const l of listingRows ?? []) {
      listingMap[l.id] = {
        title: l.title,
        image: l.images?.[0],
        type: l.type === 'service' ? 'service' : 'product',
      };
    }

    const latestPaymentByOrder: Record<string, {
      gateway_provider: string | null;
      gateway_order_id: string | null;
      gateway_payment_id: string | null;
      method: string | null;
      status: string;
    }> = {};
    for (const pr of paymentRows ?? []) {
      if (!latestPaymentByOrder[pr.order_id]) {
        latestPaymentByOrder[pr.order_id] = pr;
      }
    }

    const orderParticipantsMap: Record<string, { buyerId: string; sellerId: string }> = {};
    for (const o of orderRows) {
      orderParticipantsMap[o.id] = { buyerId: o.buyer_id, sellerId: o.seller_id };
    }

    const notesCountMap: Record<string, number> = {};
    const mappedNotes: OrderNote[] = await Promise.all(
      (noteRows ?? []).map(async (n: {
        id: string;
        order_id: string;
        author_id: string;
        body: string;
        is_encrypted?: boolean;
        attachment_url: string | null;
        created_at: string;
      }) => {
        notesCountMap[n.order_id] = (notesCountMap[n.order_id] || 0) + 1;
        const participants = orderParticipantsMap[n.order_id];
        let body = n.body;
        const encrypted = Boolean(n.is_encrypted) || isEncryptedPayload(n.body);
        if (encrypted && participants) {
          const peerId = participants.buyerId === userId ? participants.sellerId : participants.buyerId;
          const peerPubKey = profileMap[peerId]?.pubKey;
          body = await decryptOrderText(
            n.body,
            userId,
            peerPubKey,
            orderE2EEContext(participants.buyerId, participants.sellerId),
          );
        }
        return {
          id: n.id,
          orderId: n.order_id,
          authorId: n.author_id,
          authorName: profileMap[n.author_id]?.name ?? 'User',
          authorAvatar: profileMap[n.author_id]?.avatar,
          body,
          isEncrypted: encrypted,
          attachmentUrl: n.attachment_url ?? undefined,
          createdAt: n.created_at,
        };
      }),
    );
    setOrderNotes(mappedNotes);

    const mappedOrders: Order[] = await Promise.all(
      orderRows.map(async (o: {
        id: string;
        listing_id: string | null;
        package_id: string | null;
        buyer_id: string;
        seller_id: string;
        startup_id: string | null;
        status: string;
        amount: number;
        amount_paise?: number;
        currency?: string;
        inquiry_message: string;
        is_encrypted?: boolean;
        payment_method?: string | null;
        payment_ref?: string | null;
        payment_status?: string | null;
        accepted_at?: string | null;
        delivered_at?: string | null;
        expected_delivery_at?: string | null;
        is_delayed?: boolean | null;
        delayed_until?: string | null;
        delay_reason?: string | null;
        delay_count?: number | null;
        cancelled_by?: 'buyer' | 'seller' | 'system' | null;
        cancellation_reason?: string | null;
        cancelled_at?: string | null;
        disputed_at?: string | null;
        dispute_reason?: string | null;
        dispute_status?: 'open' | 'resolved_refund' | 'resolved_release' | 'dismissed' | null;
        receipt_number?: string | null;
        created_at: string;
      }) => {
        const peerId = o.buyer_id === userId ? o.seller_id : o.buyer_id;
        const peerPubKey = profileMap[peerId]?.pubKey;
        const encrypted = Boolean(o.is_encrypted) || isEncryptedPayload(o.inquiry_message);
        const inquiryMessage = encrypted
          ? await decryptOrderText(
              o.inquiry_message || '',
              userId,
              peerPubKey,
              orderE2EEContext(o.buyer_id, o.seller_id),
            )
          : (o.inquiry_message || '');

        const pr = latestPaymentByOrder[o.id];
        const listed = o.listing_id ? listingMap[o.listing_id] : undefined;

        return {
          id: o.id,
          listingId: o.listing_id || '',
          listingTitle: listed?.title || 'Campus Order',
          listingImage: listed?.image,
          listingType: listed?.type,
          packageId: o.package_id,
          buyerId: o.buyer_id,
          buyerName: profileMap[o.buyer_id]?.name ?? 'Buyer',
          buyerAvatar: profileMap[o.buyer_id]?.avatar,
          sellerId: o.seller_id,
          sellerName: profileMap[o.seller_id]?.name ?? 'Seller',
          sellerAvatar: profileMap[o.seller_id]?.avatar,
          startupId: o.startup_id,
          status: o.status as OrderStatus,
          amount: Number(o.amount) || 0,
          amountPaise: o.amount_paise ?? Math.round((Number(o.amount) || 0) * 100),
          currency: o.currency || 'INR',
          inquiryMessage,
          isEncrypted: encrypted,
          paymentMethod: o.payment_method || pr?.method || undefined,
          paymentRef: o.payment_ref || pr?.gateway_payment_id || pr?.gateway_order_id || undefined,
          paymentStatus: (o.payment_status as Order['paymentStatus']) || 'unpaid',
          gatewayProvider: pr?.gateway_provider ?? undefined,
          gatewayOrderId: pr?.gateway_order_id ?? undefined,
          gatewayPaymentId: pr?.gateway_payment_id ?? undefined,
          acceptedAt: o.accepted_at ?? null,
          deliveredAt: o.delivered_at ?? null,
          expectedDeliveryAt: o.expected_delivery_at ?? null,
          isDelayed: Boolean(o.is_delayed),
          delayedUntil: o.delayed_until ?? null,
          delayReason: o.delay_reason ?? null,
          delayCount: o.delay_count ?? 0,
          cancelledBy: o.cancelled_by ?? null,
          cancellationReason: o.cancellation_reason ?? null,
          cancelledAt: o.cancelled_at ?? null,
          disputedAt: o.disputed_at ?? null,
          disputeReason: o.dispute_reason ?? null,
          disputeStatus: o.dispute_status ?? null,
          receiptNumber: o.receipt_number ?? null,
          createdAt: o.created_at,
          notesCount: notesCountMap[o.id] || 0,
        };
      }),
    );
    setOrders(mappedOrders);

    // Also load seller escrow settlement ledger for the signed-in user
    const { data: ledgerRows } = await supabase
      .from('seller_ledger_entries')
      .select('*')
      .eq('seller_id', userId)
      .order('created_at', { ascending: false });

    setSellerLedger(
      (ledgerRows ?? []).map((r: {
        id: string;
        order_id: string;
        seller_id: string;
        gross_amount_paise: number;
        platform_fee_bps: number;
        platform_fee_paise: number;
        net_amount_paise: number;
        currency: string;
        status: SellerLedgerEntry['status'];
        available_at: string | null;
        created_at: string;
      }) => ({
        id: r.id,
        orderId: r.order_id,
        sellerId: r.seller_id,
        grossAmountPaise: Number(r.gross_amount_paise) || 0,
        platformFeeBps: Number(r.platform_fee_bps) || 0,
        platformFeePaise: Number(r.platform_fee_paise) || 0,
        netAmountPaise: Number(r.net_amount_paise) || 0,
        currency: r.currency || 'INR',
        status: r.status,
        availableAt: r.available_at,
        createdAt: r.created_at,
      })),
    );
  }, []);

  // ─── Load user-specific data ───
  const loadUserData = useCallback(async (userId: string) => {
    // Favourite products
    const { data: favProds } = await supabase
      .from('favourite_products')
      .select('product_id')
      .eq('user_id', userId);
    setFavouriteProducts((favProds ?? []).map((f: { product_id: string }) => f.product_id));

    // Favourite sellers
    const { data: favSellers } = await supabase
      .from('favourite_sellers')
      .select('seller_id')
      .eq('user_id', userId);
    setFavouriteSellers((favSellers ?? []).map((f: { seller_id: string }) => f.seller_id));

    // Following
    const { data: followRows } = await supabase
      .from('follows')
      .select('followee_id')
      .eq('follower_id', userId);
    setFollowing((followRows ?? []).map((f: { followee_id: string }) => f.followee_id));

    // Blocked users
    const { data: blockRows } = await supabase
      .from('blocked_users')
      .select('blocked_id, created_at')
      .eq('blocker_id', userId);
    const blockedRows = (blockRows ?? []) as { blocked_id: string; created_at: string }[];
    const blockedIds = blockedRows.map(b => b.blocked_id);
    if (blockedIds.length > 0) {
      const { data: blockedProfiles } = await supabase
        .from('profiles')
        .select('id, name, avatar')
        .in('id', blockedIds);
      setBlockedUsers((blockedProfiles ?? []).map((p: { id: string; name: string; avatar: string }, i: number) => ({
        id: `${p.id}-${i}`,
        userId: p.id,
        userName: p.name,
        userAvatar: p.avatar,
        blockedDate: blockedRows[i]?.created_at ?? new Date().toISOString(),
      })));
    } else {
      setBlockedUsers([]);
    }

    // Conversations with messages
    const { data: convRows } = await supabase
      .from('conversations')
      .select('*')
      .or(`participant1_id.eq.${userId},participant2_id.eq.${userId}`)
      .order('last_message_at', { ascending: false });
    if (convRows && convRows.length > 0) {
      const convs: Conversation[] = [];
      for (const cr of convRows as ConversationRow[]) {
        const otherId = cr.participant1_id === userId ? cr.participant2_id : cr.participant1_id;
        const { data: otherProfile } = await supabase
          .from('profiles')
          .select('name, avatar, verified')
          .eq('id', otherId)
          .maybeSingle();
        const { data: msgRows } = await supabase
          .from('messages')
          .select('*')
          .eq('conversation_id', cr.id)
          .order('created_at', { ascending: true });
        const msgs = (msgRows ?? []).map((m: MessageRow) => ({
          id: m.id,
          senderId: m.sender_id,
          text: m.text,
          date: m.created_at,
        }));
        const unread = (msgRows ?? []).filter((m: MessageRow) => !m.read && m.sender_id !== userId).length;
        convs.push({
          id: cr.id,
          participantId: otherId,
          participantName: otherProfile?.name ?? '',
          participantAvatar: otherProfile?.avatar ?? '',
          participantVerified: otherProfile?.verified ?? false,
          productId: cr.product_id ?? undefined,
          productTitle: cr.product_title ?? undefined,
          productImage: cr.product_image ?? undefined,
          messages: msgs,
          lastMessageDate: cr.last_message_at ?? cr.created_at,
          unread,
        });
      }
      setConversations(convs);
    } else {
      setConversations([]);
    }

    // Quotes/Offers (where user is buyer or seller)
    const { data: quoteRows } = await supabase
      .from('quotes')
      .select('*')
      .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);
    const uniqueQuotes = quoteRows ?? [];
    if (uniqueQuotes.length > 0) {
      const buyerIds = [...new Set(uniqueQuotes.map((o: QuoteRow) => o.buyer_id))];
      const { data: buyerProfiles } = await supabase
        .from('profiles')
        .select('id, name, avatar')
        .in('id', buyerIds);
      const buyerMap: Record<string, { name: string; avatar: string }> = {};
      for (const b of buyerProfiles ?? []) {
        buyerMap[b.id] = { name: b.name, avatar: b.avatar };
      }
      setOffers(uniqueQuotes.map((o: QuoteRow) => {
        const b = buyerMap[o.buyer_id];
        return {
          id: o.id,
          productId: o.listing_id,
          buyerId: o.buyer_id,
          buyerName: b?.name ?? '',
          buyerAvatar: b?.avatar ?? '',
          amount: Number(o.amount),
          status: o.status as Offer['status'],
          counterAmount: o.counter_amount ? Number(o.counter_amount) : undefined,
          date: o.created_at,
          message: o.message ?? undefined,
        };
      }));
    } else {
      setOffers([]);
    }

    // Notifications
    const { data: notifRows } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    setNotifications((notifRows ?? []).map((n: NotificationRow) => ({
      id: n.id,
      type: n.type as NotificationItem['type'],
      title: n.title,
      description: n.description,
      date: n.created_at,
      read: n.read,
      link: n.link ?? undefined,
    })));

    // Initialize user's device E2EE keypair & load real Supabase orders/notes/payments
    await ensureUserE2EEKeyPair(userId);
    await loadOrdersForUser(userId);
  }, [loadOrdersForUser]);

  const refreshOrders = useCallback(async () => {
    if (!currentUser?.id) return;
    await loadOrdersForUser(currentUser.id);
  }, [currentUser?.id, loadOrdersForUser]);

  // ─── Auth state listener + initial load ───
  useEffect(() => {
    let mounted = true;

    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      if (session?.user) {
        (async () => {
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();
          if (profile && mounted) {
            const u = mapProfile(profile as ProfileRow);
            setCurrentUser(u);
            setVerificationStatus(u.verificationStatus);
            setIsAuthed(true);
            await loadUserData(u.id);
          }
          setAuthLoading(false);
        })();
      } else {
        setAuthLoading(false);
      }
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      (async () => {
        if (session?.user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();
          if (profile && mounted) {
            const u = mapProfile(profile as ProfileRow);
            setCurrentUser(u);
            setVerificationStatus(u.verificationStatus);
            setIsAuthed(true);
            await loadUserData(u.id);
          }
        } else {
          setCurrentUser(null);
          setIsAuthed(false);
          setVerificationStatus('none');
          setOrders([]);
          setOrderNotes([]);
          setConversations([]);
          setNotifications([]);
          setOffers([]);
          setBlockedUsers([]);
          setFavouriteProducts([]);
          setFavouriteSellers([]);
          setSavedPosts([]);
          setFollowing([]);
          setLikedPostIds([]);
        }
        setAuthLoading(false);
      })();
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load public data on mount and when currentUser changes (for likes/saves)
  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  const loginAsDemoFounder = useCallback(() => {
    void supabase.auth.signInWithPassword({
      email: 'test1@amplofy.dev',
      password: 'AmplofyTest#2026',
    });
  }, []);

  // ─── Auth methods ───
  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  }, []);

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error) return { error: error.message };
    if (!data.user) return { error: 'Account creation failed. Please try again.' };
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setCurrentUser(null);
    setIsAuthed(false);
    setVerificationStatus('none');
    setOrders([]);
    setOrderNotes([]);
    setConversations([]);
    setNotifications([]);
    setOffers([]);
    setBlockedUsers([]);
    setFavouriteProducts([]);
    setFavouriteSellers([]);
    setSavedPosts([]);
    setFollowing([]);
    setLikedPostIds([]);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) return { error: error.message };
    return { error: null };
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!currentUser) return { error: 'Not signed in.' };
    const { error } = await supabase.auth.signOut();
    // Note: actual user deletion from auth.users requires admin/service role
    // For now, we sign out and clear local state. Full deletion would need an edge function.
    if (error) return { error: error.message };
    setCurrentUser(null);
    setIsAuthed(false);
    setVerificationStatus('none');
    return { error: null };
  }, [currentUser]);

  const updateProfile = useCallback(async (updates: Partial<User>) => {
    if (!currentUser) return { error: 'Not signed in.' };
    const dbUpdates: Record<string, unknown> = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.username !== undefined) dbUpdates.username = updates.username;
    if (updates.avatar !== undefined) dbUpdates.avatar = updates.avatar;
    if (updates.bio !== undefined) dbUpdates.bio = updates.bio;
    if (updates.location !== undefined) dbUpdates.location = updates.location;
    if (updates.campus !== undefined) dbUpdates.campus = updates.campus;
    if (updates.course !== undefined) dbUpdates.course = updates.course;
    if (updates.yearOfStudy !== undefined) dbUpdates.year_of_study = updates.yearOfStudy;
    if (updates.interests !== undefined) dbUpdates.interests = updates.interests;
    if (updates.skills !== undefined) dbUpdates.skills = updates.skills;
    if (updates.accountType !== undefined) dbUpdates.account_type = updates.accountType;
    if (updates.college !== undefined) dbUpdates.college = updates.college;
    if (updates.department !== undefined) dbUpdates.department = updates.department;
    if (updates.year !== undefined) dbUpdates.year = updates.year;
    if (updates.isVerified !== undefined) {
      dbUpdates.is_verified = updates.isVerified;
      dbUpdates.verified = updates.isVerified;
    }
    if (updates.contactWhatsapp !== undefined) dbUpdates.contact_whatsapp = updates.contactWhatsapp;
    if (updates.contactEmail !== undefined) dbUpdates.contact_email = updates.contactEmail;
    if (updates.contactInstagram !== undefined) dbUpdates.contact_instagram = updates.contactInstagram;
    if (updates.showContact !== undefined) dbUpdates.show_contact = updates.showContact;

    const { error } = await supabase
      .from('profiles')
      .update(dbUpdates)
      .eq('id', currentUser.id);
    if (error) return { error: error.message };
    setCurrentUser(prev => prev ? { ...prev, ...updates } : prev);
    return { error: null };
  }, [currentUser]);

  // ─── Verification ───
  const submitVerification = useCallback(async (data: {
    studentType: 'school' | 'college';
    campus: string;
    documentFile?: File;
  }) => {
    if (!currentUser) return { error: 'Not signed in.' };

    let documentPath: string | null = null;

    if (data.documentFile) {
      const filePath = `${currentUser.id}/${Date.now()}-${data.documentFile.name}`;
      const { error: uploadError } = await supabase.storage
        .from('verification-documents')
        .upload(filePath, data.documentFile);
      if (uploadError) return { error: uploadError.message };
      documentPath = filePath;
    }

    const { error: insertError } = await supabase
      .from('verification_requests')
      .insert({
        user_id: currentUser.id,
        student_type: data.studentType,
        campus: data.campus,
        document_path: documentPath,
        status: 'pending',
      });
    if (insertError) return { error: insertError.message };

    // Update profile verification status
    const { error: profileError } = await supabase
      .from('profiles')
      .update({ verification_status: 'pending' })
      .eq('id', currentUser.id);
    if (profileError) return { error: profileError.message };

    setVerificationStatus('pending');
    setCurrentUser(prev => prev ? { ...prev, verificationStatus: 'pending' } : prev);
    return { error: null };
  }, [currentUser]);

  // ─── Products (stored in consolidated listings table) ───
  const addProduct = useCallback(async (product: Omit<Product, 'id' | 'postedDate'>) => {
    if (!currentUser) return { error: 'Not signed in.' };
    const mappedStatus = product.featured
      ? 'featured'
      : product.listingStatus === 'draft'
        ? 'draft'
        : 'live';
    const { data, error } = await supabase
      .from('listings')
      .insert({
        type: product.listingType === 'service' ? 'service' : 'product',
        owner_type: 'profile',
        title: product.title,
        description: product.description,
        base_price: product.price,
        category: product.category,
        condition: product.condition,
        status: mappedStatus,
        transaction_status: product.transactionStatus,
        images: product.images,
        location: product.location,
        campus: product.campus,
        quantity: product.quantity,
        tags: product.tags,
      })
      .select()
      .single();
    if (error) return { error: error.message };
    // Add to local state
    setProducts(prev => [mapListingToProduct(data as ListingRow, {
      name: currentUser.name,
      avatar: currentUser.avatar,
      verified: currentUser.verified,
    }), ...prev]);
    return { error: null, id: data.id };
  }, [currentUser]);

  const updateProductTransactionStatus = useCallback(async (productId: string, status: TransactionStatus) => {
    const { error } = await supabase
      .from('listings')
      .update({ transaction_status: status })
      .eq('id', productId);
    if (error) {
      console.error('Failed to update transaction status:', error.message);
      return;
    }
    setProducts(prev => prev.map(p => p.id === productId ? { ...p, transactionStatus: status } : p));
  }, []);

  const deleteProduct = useCallback(async (productId: string) => {
    const { error } = await supabase
      .from('listings')
      .delete()
      .eq('id', productId);
    if (error) return { error: error.message };
    setProducts(prev => prev.filter(p => p.id !== productId));
    return { error: null };
  }, []);

  // ─── Wanted Requests ───
  const addWantedRequest = useCallback(async (req: Omit<WantedRequest, 'id' | 'date'>) => {
    if (!currentUser) return { error: 'Not signed in.' };
    const { data, error } = await supabase
      .from('wanted_requests')
      .insert({
        requester_id: currentUser.id,
        title: req.title,
        description: req.description,
        category: req.category,
        budget_min: req.budgetMin,
        budget_max: req.budgetMax,
        location: req.location,
        campus: req.campus,
        expiry_date: req.expiryDate,
        status: 'active',
      })
      .select()
      .single();
    if (error) return { error: error.message };
    setWantedRequests(prev => [{
      id: data.id,
      title: req.title,
      description: req.description,
      category: req.category,
      budgetMin: req.budgetMin,
      budgetMax: req.budgetMax,
      location: req.location,
      campus: req.campus,
      requesterId: currentUser.id,
      requesterName: currentUser.name,
      requesterAvatar: currentUser.avatar,
      requesterVerified: currentUser.verified,
      date: data.created_at,
      expiryDate: req.expiryDate,
      status: 'active',
    }, ...prev]);
    return { error: null };
  }, [currentUser]);

  const deleteWantedRequest = useCallback(async (id: string) => {
    const { error } = await supabase
      .from('wanted_requests')
      .delete()
      .eq('id', id);
    if (error) return { error: error.message };
    setWantedRequests(prev => prev.filter(r => r.id !== id));
    return { error: null };
  }, []);

  // ─── Offers / Quotes (stored in consolidated quotes table) ───
  const makeOffer = useCallback(async (offer: Omit<Offer, 'id' | 'date' | 'status'>) => {
    if (!currentUser) return { error: 'Not signed in.' };

    // Fetch listing seller_id & title before inserting quote
    const { data: listing } = await supabase
      .from('listings')
      .select('seller_id, title')
      .eq('id', offer.productId)
      .maybeSingle();

    if (!listing) return { error: 'Listing not found.' };

    const { data, error } = await supabase
      .from('quotes')
      .insert({
        listing_id: offer.productId,
        buyer_id: currentUser.id,
        seller_id: listing.seller_id,
        amount: offer.amount,
        status: 'pending',
        message: offer.message ?? '',
      })
      .select()
      .single();
    if (error) return { error: error.message };

    // Create notification for seller
    await supabase.from('notifications').insert({
      user_id: listing.seller_id,
      type: 'offer',
      title: 'New offer received',
      description: `${currentUser.name} offered ₹${offer.amount} for ${listing.title}`,
      actor_id: currentUser.id,
      link: `/product/${offer.productId}`,
    });

    setOffers(prev => [...prev, {
      id: data.id,
      productId: offer.productId,
      buyerId: currentUser.id,
      buyerName: currentUser.name,
      buyerAvatar: currentUser.avatar,
      amount: offer.amount,
      status: 'pending',
      date: data.created_at,
      message: offer.message,
    }]);
    return { error: null };
  }, [currentUser]);

  const respondToOffer = useCallback(async (offerId: string, status: 'accepted' | 'rejected' | 'countered', counterAmount?: number) => {
    const updateData: Record<string, unknown> = { status };
    if (counterAmount !== undefined) updateData.counter_amount = counterAmount;
    const { error } = await supabase
      .from('quotes')
      .update(updateData)
      .eq('id', offerId);
    if (error) return { error: error.message };

    setOffers(prev => prev.map(o => o.id === offerId ? {
      ...o,
      status,
      counterAmount: counterAmount ?? o.counterAmount,
    } : o));
    return { error: null };
  }, []);

  // ─── Blocked Users ───
  const blockUser = useCallback(async (userId: string) => {
    if (!currentUser) return { error: 'Not signed in.' };
    const { data, error } = await supabase
      .from('blocked_users')
      .insert({ blocker_id: currentUser.id, blocked_id: userId })
      .select()
      .single();
    if (error) return { error: error.message };

    const { data: profile } = await supabase
      .from('profiles')
      .select('name, avatar')
      .eq('id', userId)
      .maybeSingle();
    setBlockedUsers(prev => [...prev, {
      id: data.id,
      userId,
      userName: profile?.name ?? '',
      userAvatar: profile?.avatar ?? '',
      blockedDate: data.created_at,
    }]);
    return { error: null };
  }, [currentUser]);

  const unblockUser = useCallback(async (userId: string) => {
    if (!currentUser) return { error: 'Not signed in.' };
    const { error } = await supabase
      .from('blocked_users')
      .delete()
      .eq('blocker_id', currentUser.id)
      .eq('blocked_id', userId);
    if (error) return { error: error.message };
    setBlockedUsers(prev => prev.filter(b => b.userId !== userId));
    return { error: null };
  }, [currentUser]);

  // ─── Favourites ───
  const toggleProductFavourite = useCallback(async (id: string) => {
    if (!currentUser) return;
    const isFav = favouriteProducts.includes(id);
    if (isFav) {
      await supabase.from('favourite_products').delete().eq('user_id', currentUser.id).eq('product_id', id);
      setFavouriteProducts(prev => prev.filter(f => f !== id));
    } else {
      await supabase.from('favourite_products').insert({ user_id: currentUser.id, product_id: id });
      setFavouriteProducts(prev => [...prev, id]);
    }
  }, [currentUser, favouriteProducts]);

  const toggleSellerFavourite = useCallback(async (id: string) => {
    if (!currentUser) return;
    const isFav = favouriteSellers.includes(id);
    if (isFav) {
      await supabase.from('favourite_sellers').delete().eq('user_id', currentUser.id).eq('seller_id', id);
      setFavouriteSellers(prev => prev.filter(f => f !== id));
    } else {
      await supabase.from('favourite_sellers').insert({ user_id: currentUser.id, seller_id: id });
      setFavouriteSellers(prev => [...prev, id]);
    }
  }, [currentUser, favouriteSellers]);

  const togglePostSave = useCallback(async (id: string) => {
    if (!currentUser) return;
    const isSaved = savedPosts.includes(id);
    if (isSaved) {
      await supabase.from('saved_posts').delete().eq('user_id', currentUser.id).eq('post_id', id);
      setSavedPosts(prev => prev.filter(f => f !== id));
    } else {
      await supabase.from('saved_posts').insert({ user_id: currentUser.id, post_id: id });
      setSavedPosts(prev => [...prev, id]);
    }
  }, [currentUser, savedPosts]);

  // ─── Following ───
  const toggleFollow = useCallback(async (id: string) => {
    if (!currentUser) return;
    const isFollowing = following.includes(id);
    if (isFollowing) {
      await supabase.from('follows').delete().eq('follower_id', currentUser.id).eq('followee_id', id);
      setFollowing(prev => prev.filter(f => f !== id));
    } else {
      await supabase.from('follows').insert({ follower_id: currentUser.id, followee_id: id });
      setFollowing(prev => [...prev, id]);
      // Create notification
      await supabase.from('notifications').insert({
        user_id: id,
        type: 'follow',
        title: 'New follower',
        description: `${currentUser.name} started following you`,
        actor_id: currentUser.id,
      });
    }
  }, [currentUser, following]);

  // ─── Messaging ───
  const startConversation = useCallback(async (sellerId: string, productId?: string): Promise<string | null> => {
    if (!currentUser) return null;

    // Check if conversation already exists between these two users
    const { data: existing } = await supabase
      .from('conversations')
      .select('*')
      .or(`and(participant1_id.eq.${currentUser.id},participant2_id.eq.${sellerId}),and(participant1_id.eq.${sellerId},participant2_id.eq.${currentUser.id})`)
      .maybeSingle();

    if (existing) return existing.id;

    // Get product info if applicable
    let productTitle: string | null = null;
    let productImage: string | null = null;
    if (productId) {
      const { data: product } = await supabase
        .from('listings')
        .select('title, images')
        .eq('id', productId)
        .maybeSingle();
      if (product) {
        productTitle = product.title;
        productImage = product.images?.[0] ?? null;
      }
    }

    const { data, error } = await supabase
      .from('conversations')
      .insert({
        participant1_id: currentUser.id,
        participant2_id: sellerId,
        product_id: productId ?? null,
        product_title: productTitle,
        product_image: productImage,
      })
      .select()
      .single();
    if (error) return null;

    // Add to local state
    const { data: sellerProfile } = await supabase
      .from('profiles')
      .select('name, avatar, verified')
      .eq('id', sellerId)
      .maybeSingle();
    setConversations(prev => [{
      id: data.id,
      participantId: sellerId,
      participantName: sellerProfile?.name ?? '',
      participantAvatar: sellerProfile?.avatar ?? '',
      participantVerified: sellerProfile?.verified ?? false,
      productId: productId,
      productTitle: productTitle ?? undefined,
      productImage: productImage ?? undefined,
      messages: [],
      lastMessageDate: data.created_at,
      unread: 0,
    }, ...prev]);

    return data.id;
  }, [currentUser]);

  const sendMessage = useCallback(async (conversationId: string, text: string) => {
    if (!currentUser) return { error: 'Not signed in.' };
    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: currentUser.id,
        text,
      })
      .select()
      .single();
    if (error) return { error: error.message };

    // Update conversation's last_message_at
    await supabase
      .from('conversations')
      .update({ last_message_at: new Date().toISOString() })
      .eq('id', conversationId);

    // Create notification for the other participant
    const conv = conversations.find(c => c.id === conversationId);
    if (conv) {
      await supabase.from('notifications').insert({
        user_id: conv.participantId,
        type: 'message',
        title: 'New message',
        description: `${currentUser.name}: ${text.slice(0, 50)}`,
        actor_id: currentUser.id,
        link: '/messages',
      });
    }

    setConversations(prev => prev.map(c => c.id === conversationId ? {
      ...c,
      messages: [...c.messages, {
        id: data.id,
        senderId: currentUser.id,
        text,
        date: data.created_at,
      }],
      lastMessageDate: data.created_at,
    } : c));
    return { error: null };
  }, [currentUser, conversations]);

  // ─── Notifications ───
  const markNotificationRead = useCallback(async (id: string) => {
    await supabase.from('notifications').update({ read: true }).eq('id', id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    if (!currentUser) return;
    await supabase.from('notifications').update({ read: true }).eq('user_id', currentUser.id).eq('read', false);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  }, [currentUser]);

  // ─── Posts ───
  const togglePostLike = useCallback(async (id: string) => {
    if (!currentUser) return;
    const isLiked = likedPostIds.includes(id);
    if (isLiked) {
      await supabase.from('post_likes').delete().eq('user_id', currentUser.id).eq('post_id', id);
      setLikedPostIds(prev => prev.filter(l => l !== id));
      setPosts(prev => prev.map(p => p.id === id ? { ...p, likes: Math.max(0, p.likes - 1), liked: false } : p));
    } else {
      await supabase.from('post_likes').insert({ user_id: currentUser.id, post_id: id });
      setLikedPostIds(prev => [...prev, id]);
      setPosts(prev => prev.map(p => p.id === id ? { ...p, likes: p.likes + 1, liked: true } : p));
    }
  }, [currentUser, likedPostIds]);

  const addComment = useCallback(async (postId: string, text: string) => {
    if (!currentUser) return { error: 'Not signed in.' };
    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: postId,
        author_id: currentUser.id,
        text,
      })
      .select()
      .single();
    if (error) return { error: error.message };

    // Update comments_count on post
    const { error: rpcError } = await supabase.rpc('increment_comments_count', { post_id: postId });
    if (rpcError) {
      // Fallback: manual update
      await supabase.from('posts').update({
        comments_count: (posts.find(p => p.id === postId)?.comments.length ?? 0) + 1,
      }).eq('id', postId);
    }

    setPosts(prev => prev.map(p => p.id === postId ? {
      ...p,
      comments: [...p.comments, {
        id: data.id,
        authorId: currentUser.id,
        authorName: currentUser.name,
        authorAvatar: currentUser.avatar,
        text,
        date: data.created_at,
      }],
    } : p));
    return { error: null };
  }, [currentUser, posts]);

  // Update posts with liked/saved state when those arrays change
  useEffect(() => {
    setPosts(prev => prev.map(p => ({
      ...p,
      liked: likedPostIds.includes(p.id),
      saved: savedPosts.includes(p.id),
    })));
  }, [likedPostIds, savedPosts]);

  const unreadNotificationCount = notifications.filter(n => !n.read).length;

  // ─── Campus Marketplace Handlers ───
  const getStartupBySlug = useCallback((slug: string) => {
    return startups.find(s => s.slug === slug);
  }, [startups]);

  const getListingById = useCallback((id: string) => {
    return listings.find(l => l.id === id);
  }, [listings]);

  const addListing = useCallback(async (listingData: Partial<Listing>): Promise<{ error: string | null; id?: string }> => {
    if (!currentUser?.id) {
      return { error: 'Please sign in to publish a listing.' };
    }

    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const requestedStartup = listingData.startupId
      ? startups.find(s => s.id === listingData.startupId && s.ownerId === currentUser.id)
      : undefined;
    const validStartupId =
      requestedStartup?.id && uuidRe.test(requestedStartup.id) ? requestedStartup.id : null;

    const listingType = listingData.type || 'product';
    const ownerType: 'profile' | 'startup' = validStartupId ? 'startup' : 'profile';
    const images =
      listingData.images && listingData.images.length > 0
        ? listingData.images
        : ['https://images.pexels.com/photos/303383/pexels-photo-303383.jpeg?auto=compress&cs=tinysrgb&w=800'];
    const basePrice = Number(listingData.basePrice ?? listingData.price ?? 0);
    const deliveryDays = Math.max(1, Number(listingData.deliveryDays) || 1);
    const quantity = typeof listingData.quantity === 'number' && listingData.quantity >= 0 ? listingData.quantity : 5;
    const priceType =
      listingData.priceType ||
      (listingType === 'service' ? 'starting_at' : 'fixed');

    const { data: inserted, error: insertErr } = await supabase
      .from('listings')
      .insert({
        seller_id: currentUser.id,
        type: listingType,
        owner_type: ownerType,
        startup_id: validStartupId,
        title: (listingData.title || 'Untitled Listing').trim(),
        description: (listingData.description || '').trim(),
        category: listingData.category || 'Other',
        condition: listingType === 'service' ? 'N/A' : (listingData.condition || 'New'),
        status: listingData.status || 'live',
        price_type: priceType,
        base_price: basePrice,
        delivery_days: deliveryDays,
        images,
        location: listingData.location || currentUser.location || 'On Campus',
        campus: listingData.campus || currentUser.campus || 'Main Campus',
        quantity,
        accept_custom_quotes: listingData.acceptCustomQuotes ?? true,
      })
      .select()
      .single();

    if (insertErr || !inserted) {
      console.error('Failed to persist listing to Supabase:', insertErr?.message);
      return { error: insertErr?.message || 'Failed to save listing to database.' };
    }

    // save packages to service_packages so we get real uuids instead of fake pkg- strings
    let savedPackages: ServicePackage[] = [];
    if (listingType === 'service' && listingData.packages && listingData.packages.length > 0) {
      const tiers: Array<'basic' | 'standard' | 'premium'> = ['basic', 'standard', 'premium'];
      const packagePayload = listingData.packages.map((p, idx) => {
        const tier = p.tier || tiers[idx] || 'basic';
        return {
          listing_id: inserted.id,
          tier,
          title: p.title || (p as any).name || `${tier.charAt(0).toUpperCase() + tier.slice(1)} Package`,
          price: Number(p.price) || basePrice,
          delivery_days: Math.max(1, Number(p.deliveryDays) || deliveryDays),
          revisions: Math.max(0, Number(p.revisions) || 1),
          features: Array.isArray(p.features) ? p.features : [],
        };
      });

      const { data: pkgRows, error: pkgErr } = await supabase
        .from('service_packages')
        .insert(packagePayload)
        .select();

      if (pkgErr) {
        console.warn('Listing saved, but failed to persist service_packages:', pkgErr.message);
      } else if (pkgRows) {
        savedPackages = pkgRows.map(p => ({
          id: p.id,
          listingId: p.listing_id,
          tier: p.tier as ServicePackage['tier'],
          title: p.title,
          price: Number(p.price) || 0,
          deliveryDays: Number(p.delivery_days) || 1,
          revisions: Number(p.revisions) || 1,
          features: p.features || [],
        }));
      }
    }

    const newListing: Listing = {
      id: inserted.id,
      sellerId: inserted.seller_id,
      type: inserted.type === 'service' ? 'service' : 'product',
      ownerType: inserted.owner_type === 'startup' ? 'startup' : 'profile',
      startupId: inserted.startup_id,
      title: inserted.title,
      description: inserted.description,
      category: inserted.category,
      condition: inserted.condition || 'N/A',
      status: (inserted.status as Listing['status']) || 'live',
      acceptingOrders: inserted.accepting_orders ?? true,
      transactionStatus: (inserted.transaction_status as Listing['transactionStatus']) || 'available',
      quantity: typeof inserted.quantity === 'number' ? inserted.quantity : quantity,
      reservedQuantity: typeof inserted.reserved_quantity === 'number' ? inserted.reserved_quantity : 0,
      trackCapacity: inserted.track_capacity ?? true,
      autoClosedOutOfStock: inserted.auto_closed_out_of_stock ?? false,
      priceType: (inserted.price_type as Listing['priceType']) || priceType,
      basePrice: Number(inserted.base_price) || 0,
      deliveryDays: Number(inserted.delivery_days) || deliveryDays,
      images: inserted.images || images,
      location: inserted.location || currentUser.location || 'On Campus',
      distance: '0.2 mi',
      campus: inserted.campus || currentUser.campus || 'Main Campus',
      rating: Number(inserted.rating) || 5.0,
      reviewCount: Number(inserted.review_count) || 0,
      views: Number(inserted.views) || 0,
      acceptCustomQuotes: inserted.accept_custom_quotes ?? true,
      packages: savedPackages,
      startup: requestedStartup,
      createdAt: inserted.created_at,
      seller: {
        id: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
        department: currentUser.department,
        college: currentUser.college,
        accountType: currentUser.accountType || 'student',
        isVerified: currentUser.isVerified || currentUser.verified || false,
        contactWhatsapp: currentUser.contactWhatsapp,
        contactEmail: currentUser.contactEmail,
        contactInstagram: currentUser.contactInstagram,
        showContact: currentUser.showContact ?? true,
      },
    };

    setListings(prev => [newListing, ...prev.filter(l => l.id !== newListing.id)]);
    if (newListing.type === 'service') {
      setServices(prev => [newListing, ...prev.filter(s => s.id !== newListing.id)]);
    } else {
      setProducts(prev => [{
        id: newListing.id,
        title: newListing.title,
        description: newListing.description,
        price: newListing.basePrice,
        category: newListing.category as Product['category'],
        condition: (newListing.condition || 'New') as Product['condition'],
        listingType: 'product',
        listingStatus: 'published',
        transactionStatus: 'available',
        images: newListing.images,
        location: newListing.location,
        campus: newListing.campus || 'Campus',
        sellerId: newListing.sellerId,
        sellerName: newListing.seller?.name || '',
        sellerAvatar: newListing.seller?.avatar || '',
        sellerVerified: newListing.seller?.isVerified || false,
        rating: 5.0,
        reviewCount: 0,
        postedDate: newListing.createdAt,
        quantity: newListing.quantity || 1,
        tags: [newListing.category],
        views: 0,
        favourites: 0,
        featured: false,
      }, ...prev]);
    }

    return { error: null, id: inserted.id };
  }, [currentUser, startups]);

  const updateListingStatus = useCallback(async (id: string, status: 'draft' | 'live' | 'featured' | 'paused') => {
    const { error } = await supabase
      .from('listings')
      .update({ status })
      .eq('id', id);
    if (error) {
      console.error('Failed to update listing status:', error.message);
    }
    setListings(prev => prev.map(l => l.id === id ? { ...l, status } : l));
    setServices(prev => prev.map(s => s.id === id ? { ...s, status } : s));
    setProducts(prev => prev.map(p => p.id === id ? { ...p, listingStatus: status === 'paused' ? 'paused' : 'published' } : p));
  }, []);

  const toggleListingAvailability = useCallback(async (
    id: string,
    acceptingOrders: boolean,
  ): Promise<{ error: string | null }> => {
    const { data, error } = await supabase.rpc('toggle_listing_availability', {
      p_listing_id: id,
      p_accepting_orders: acceptingOrders,
    });
    if (error) {
      return { error: error.message };
    }
    const updatedTxStatus = (data?.[0]?.transaction_status as Listing['transactionStatus']) ||
      (acceptingOrders ? 'available' : 'out_of_stock');

    setListings(prev =>
      prev.map(l =>
        l.id === id
          ? { ...l, acceptingOrders, transactionStatus: updatedTxStatus }
          : l,
      ),
    );
    setServices(prev =>
      prev.map(s =>
        s.id === id
          ? { ...s, acceptingOrders, transactionStatus: updatedTxStatus }
          : s,
      ),
    );
    setProducts(prev =>
      prev.map(p =>
        p.id === id
          ? {
              ...p,
              transactionStatus: (updatedTxStatus === 'out_of_stock' ? 'pending' : updatedTxStatus) as TransactionStatus,
            }
          : p,
      ),
    );
    return { error: null };
  }, []);

  const updateListingCapacity = useCallback(async (
    id: string,
    newQuantity: number,
    trackCapacity = true,
  ): Promise<{ error: string | null }> => {
    const { data, error } = await supabase.rpc('update_listing_capacity', {
      p_listing_id: id,
      p_new_quantity: Math.max(0, Math.floor(newQuantity)),
      p_track_capacity: trackCapacity,
    });
    if (error) {
      return { error: error.message };
    }
    const row = data?.[0];
    if (row) {
      const patch = {
        quantity: row.quantity as number,
        reservedQuantity: row.reserved_quantity as number,
        trackCapacity,
        acceptingOrders: row.accepting_orders as boolean,
        transactionStatus: row.transaction_status as Listing['transactionStatus'],
        autoClosedOutOfStock: trackCapacity && (row.quantity - row.reserved_quantity) <= 0,
      };
      setListings(prev => prev.map(l => l.id === id ? { ...l, ...patch } : l));
      setServices(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));
    }
    return { error: null };
  }, []);

  const deleteListing = useCallback(async (id: string) => {
    const { error } = await supabase.from('listings').delete().eq('id', id);
    if (error) {
      console.error('Failed to delete listing from Supabase:', error.message);
      return;
    }
    setListings(prev => prev.filter(l => l.id !== id));
    setServices(prev => prev.filter(s => s.id !== id));
    setProducts(prev => prev.filter(p => p.id !== id));
  }, []);

  const createOrder = useCallback(async (orderData: Partial<Order>): Promise<{ error: string | null; id?: string }> => {
    if (!currentUser?.id) {
      return { error: 'Please sign in to place an order.' };
    }
    const targetListing = listings.find(l => l.id === orderData.listingId);
    const sellerId = orderData.sellerId || targetListing?.sellerId || '';
    if (!sellerId) {
      return { error: 'Seller ID is required to create an order.' };
    }

    const plaintextMessage = orderData.inquiryMessage || '';
    let storedMessage = plaintextMessage;
    let isEncrypted = false;

    if (plaintextMessage.trim()) {
      await ensureUserE2EEKeyPair(currentUser.id);
      const sellerPubKey = await fetchUserPublicKey(sellerId);
      const enc = await encryptOrderText(
        plaintextMessage,
        currentUser.id,
        sellerPubKey,
        orderE2EEContext(currentUser.id, sellerId),
      );
      storedMessage = enc.ciphertext;
      isEncrypted = enc.isEncrypted;
    }

    // Buyer sends ONLY item reference + encrypted inquiry message —
    // buyer_id, seller_id, amount, amount_paise, status, and payment_status are derived server-side
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const safeUuid = (v?: string | null) => (v && uuidRe.test(v) ? v : null);

    const { data, error } = await supabase
      .from('orders')
      .insert({
        listing_id: safeUuid(orderData.listingId),
        package_id: safeUuid(orderData.packageId),
        startup_id: safeUuid(orderData.startupId || targetListing?.startupId),
        inquiry_message: storedMessage,
        is_encrypted: isEncrypted,
        payment_method: orderData.paymentMethod || null,
      })
      .select()
      .single();

    if (error || !data) {
      return { error: error?.message || 'Failed to create order in database.' };
    }

    const newOrder: Order = {
      id: data.id,
      listingId: data.listing_id || '',
      listingTitle: orderData.listingTitle || targetListing?.title || 'Campus Order',
      listingImage: orderData.listingImage || targetListing?.images[0],
      listingType: orderData.listingType || targetListing?.type || 'product',
      packageId: data.package_id,
      packageTier: orderData.packageTier,
      buyerId: data.buyer_id,
      buyerName: currentUser.name,
      buyerAvatar: currentUser.avatar,
      sellerId: data.seller_id,
      sellerName: orderData.sellerName || targetListing?.seller?.name || 'Seller',
      sellerAvatar: orderData.sellerAvatar || targetListing?.seller?.avatar,
      startupId: data.startup_id,
      startupName: orderData.startupName || targetListing?.startup?.name,
      status: data.status as OrderStatus,
      amount: Number(data.amount) || 0,
      amountPaise: data.amount_paise ?? Math.round((Number(data.amount) || 0) * 100),
      currency: data.currency || 'INR',
      inquiryMessage: plaintextMessage,
      isEncrypted,
      paymentMethod: data.payment_method || orderData.paymentMethod,
      paymentRef: data.payment_ref || orderData.paymentRef,
      paymentStatus: (data.payment_status as Order['paymentStatus']) || 'unpaid',
      createdAt: data.created_at,
      notesCount: plaintextMessage ? 1 : 0,
    };

    setOrders(prev => [newOrder, ...prev]);

    if (plaintextMessage) {
      const { data: noteRow } = await supabase
        .from('order_notes')
        .insert({
          order_id: data.id,
          author_id: currentUser.id,
          body: storedMessage,
          is_encrypted: isEncrypted,
        })
        .select()
        .single();

      if (noteRow) {
        setOrderNotes(prev => [
          ...prev,
          {
            id: noteRow.id,
            orderId: data.id,
            authorId: currentUser.id,
            authorName: currentUser.name,
            authorAvatar: currentUser.avatar,
            body: plaintextMessage,
            isEncrypted,
            createdAt: noteRow.created_at,
          },
        ]);
      }
    }

    return { error: null, id: data.id };
  }, [currentUser, listings]);

  const updateOrderStatus = useCallback(async (orderId: string, status: OrderStatus) => {
    const { error } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', orderId);
    if (error) {
      console.error('Failed to update order status:', error.message);
      return;
    }
    if (currentUser?.id) {
      await loadOrdersForUser(currentUser.id);
    } else {
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o));
    }
  }, [currentUser?.id, loadOrdersForUser]);

  const delayOrder = useCallback(async (
    orderId: string,
    newDeliveryAt: string,
    reason: string,
  ): Promise<{ error: string | null; apologyNote?: string }> => {
    const { data, error } = await supabase.functions.invoke('delay-order', {
      body: { orderId, newDeliveryAt, reason },
    });
    if (error || !data?.ok) {
      return { error: data?.error || error?.message || 'Unable to delay order.' };
    }
    if (currentUser?.id) {
      await loadOrdersForUser(currentUser.id);
    }
    return { error: null, apologyNote: data.apologyNote };
  }, [currentUser?.id, loadOrdersForUser]);

  const cancelOrder = useCallback(async (
    orderId: string,
    reason: string,
  ): Promise<{ error: string | null; refundStatus?: string; apologyNote?: string }> => {
    const { data, error } = await supabase.functions.invoke('cancel-order', {
      body: { orderId, reason },
    });
    if (error || !data?.ok) {
      return { error: data?.error || error?.message || 'Unable to cancel order.' };
    }
    if (currentUser?.id) {
      await loadOrdersForUser(currentUser.id);
    }
    return {
      error: null,
      refundStatus: data.refundStatus,
      apologyNote: data.apologyNote,
    };
  }, [currentUser?.id, loadOrdersForUser]);

  const openDispute = useCallback(async (
    orderId: string,
    reason: string,
  ): Promise<{ error: string | null; disputeId?: string }> => {
    const { data, error } = await supabase.functions.invoke('open-dispute', {
      body: { orderId, reason },
    });
    if (error || !data?.ok) {
      return { error: data?.error || error?.message || 'Unable to open dispute.' };
    }
    if (currentUser?.id) {
      await loadOrdersForUser(currentUser.id);
    }
    return { error: null, disputeId: data.disputeId };
  }, [currentUser?.id, loadOrdersForUser]);

  const addOrderNote = useCallback(async (noteData: Partial<OrderNote>): Promise<{ error: string | null; id?: string }> => {
    if (!currentUser?.id) {
      return { error: 'Please sign in to add an order note.' };
    }
    if (!noteData.orderId) {
      return { error: 'Order ID is required.' };
    }

    const plaintextBody = noteData.body || '';
    let storedBody = plaintextBody;
    let isEncrypted = false;

    const parentOrder = orders.find(o => o.id === noteData.orderId);
    if (parentOrder && plaintextBody.trim()) {
      const peerId = parentOrder.buyerId === currentUser.id ? parentOrder.sellerId : parentOrder.buyerId;
      await ensureUserE2EEKeyPair(currentUser.id);
      const peerPubKey = await fetchUserPublicKey(peerId);
      const enc = await encryptOrderText(
        plaintextBody,
        currentUser.id,
        peerPubKey,
        orderE2EEContext(parentOrder.buyerId, parentOrder.sellerId),
      );
      storedBody = enc.ciphertext;
      isEncrypted = enc.isEncrypted;
    }

    const { data, error } = await supabase
      .from('order_notes')
      .insert({
        order_id: noteData.orderId,
        author_id: currentUser.id,
        body: storedBody,
        is_encrypted: isEncrypted,
        attachment_url: noteData.attachmentUrl || null,
      })
      .select()
      .single();

    if (error || !data) {
      return { error: error?.message || 'Failed to add order note.' };
    }

    const newNote: OrderNote = {
      id: data.id,
      orderId: data.order_id,
      authorId: currentUser.id,
      authorName: currentUser.name,
      authorAvatar: currentUser.avatar,
      body: plaintextBody,
      isEncrypted,
      attachmentUrl: data.attachment_url ?? undefined,
      createdAt: data.created_at,
    };

    setOrderNotes(prev => [...prev, newNote]);
    setOrders(prev => prev.map(o => o.id === noteData.orderId ? { ...o, notesCount: (o.notesCount || 0) + 1 } : o));
    return { error: null, id: data.id };
  }, [currentUser, orders]);

  const addReview = useCallback(async (reviewData: Partial<Review>): Promise<{ error: string | null; id?: string }> => {
    const id = `rev-${Date.now()}`;
    const newReview: Review = {
      id,
      orderId: reviewData.orderId,
      listingId: reviewData.listingId,
      reviewerId: currentUser?.id || 'reviewer',
      reviewerName: currentUser?.name || 'Campus Reviewer',
      reviewerAvatar: currentUser?.avatar || '',
      revieweeId: reviewData.revieweeId || '',
      rating: reviewData.rating || 5,
      comment: reviewData.comment || '',
      createdAt: new Date().toISOString().split('T')[0],
    };

    setReviews(prev => [newReview, ...prev]);
    return { error: null, id };
  }, [currentUser]);

  const updateStartupPaymentDetails = useCallback(async (startupId: string, paymentDetails: StartupPaymentDetails) => {
    setStartups(prev => prev.map(s => s.id === startupId ? { ...s, paymentDetails } : s));
  }, []);

  const createStartup = useCallback(async (data: Partial<Startup>): Promise<{ error: string | null; startup?: Startup }> => {
    if (!currentUser?.id) {
      return { error: 'Please sign in to create a startup.' };
    }

    const slug = (data.name || 'startup')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    // Server derives owner_id strictly from authenticated JWT via trigger
    const { data: inserted, error } = await supabase
      .from('startups')
      .insert({
        name: data.name || 'My Campus Startup',
        slug,
        logo_url: data.logoUrl || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=compress&cs=tinysrgb&w=300',
        cover_url: data.coverUrl || 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=compress&cs=tinysrgb&w=1200',
        tagline: data.tagline || 'Student-founded venture on campus.',
        description: data.description || '',
        category: data.category || 'Development',
        college: data.college || currentUser.college || 'Campus University',
        team_size: Number(data.teamSize) || 1,
        website: data.website || '',
        social_links: data.socialLinks || {},
        contact_whatsapp: data.contactWhatsapp || currentUser.contactWhatsapp,
        contact_email: data.contactEmail || currentUser.contactEmail,
        contact_instagram: data.contactInstagram || currentUser.contactInstagram,
        show_contact: data.showContact ?? true,
      })
      .select()
      .single();

    if (error || !inserted) {
      return { error: error?.message || 'Failed to create startup.' };
    }

    const newStartup: Startup = {
      id: inserted.id,
      ownerId: inserted.owner_id,
      name: inserted.name,
      slug: inserted.slug,
      logoUrl: inserted.logo_url,
      coverUrl: inserted.cover_url,
      tagline: inserted.tagline,
      description: inserted.description,
      category: inserted.category,
      college: inserted.college,
      teamSize: Number(inserted.team_size) || 1,
      website: inserted.website || '',
      socialLinks: inserted.social_links || {},
      contactWhatsapp: inserted.contact_whatsapp,
      contactEmail: inserted.contact_email,
      contactInstagram: inserted.contact_instagram,
      showContact: inserted.show_contact ?? true,
      isVerified: inserted.is_verified ?? false,
      rating: Number(inserted.rating) || 5.0,
      reviewCount: Number(inserted.review_count) || 0,
      servicesCount: 0,
      productsCount: 0,
      paymentDetails: data.paymentDetails,
      createdAt: inserted.created_at,
    };

    setStartups(prev => [newStartup, ...prev.filter(s => s.id !== newStartup.id)]);
    return { error: null, startup: newStartup };
  }, [currentUser]);

  const registerCampusUser = useCallback(async (params: {
    name: string;
    email: string;
    password?: string;
    accountType: AccountType;
    college: string;
    department?: string;
    year?: string;
    contactWhatsapp?: string;
    contactEmail?: string;
    contactInstagram?: string;
    showContact?: boolean;
    isVerified?: boolean;
    startupData?: Partial<Startup>;
  }): Promise<{ error: string | null; user?: User }> => {
    let newId = `usr-${Date.now()}`;
    if (params.password) {
      try {
        const { data } = await supabase.auth.signUp({
          email: params.email,
          password: params.password,
          options: { data: { name: params.name } },
        });
        if (data?.user) {
          newId = data.user.id;
        }
      } catch {
        // fallback to state
      }
    }

    const newUser: User = {
      id: newId,
      name: params.name,
      username: params.email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, ''),
      email: params.email,
      avatar: `https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg?auto=compress&cs=tinysrgb&w=300`,
      bio: params.accountType === 'startup'
        ? `Founder at ${params.startupData?.name || 'Campus Venture'}.`
        : `${params.department || 'Student'} at ${params.college}.`,
      location: params.college,
      campus: params.college,
      college: params.college,
      department: params.department || 'General Studies',
      year: params.year || 'Undergraduate',
      verified: params.isVerified ?? true,
      isVerified: params.isVerified ?? true,
      verificationStatus: params.isVerified ? 'verified' : 'pending',
      accountType: params.accountType,
      contactWhatsapp: params.contactWhatsapp,
      contactEmail: params.contactEmail || params.email,
      contactInstagram: params.contactInstagram,
      showContact: params.showContact ?? true,
      role: params.accountType === 'buyer' ? 'buyer' : 'seller',
      followers: 1,
      following: 0,
      joinedDate: new Date().toISOString().split('T')[0],
      rating: 5.0,
      reviewCount: 0,
      listingCount: 0,
    };

    setCurrentUser(newUser);
    setIsAuthed(true);
    setVerificationStatus(newUser.verificationStatus);

    if (params.accountType === 'startup' && params.startupData) {
      const stpId = `stp-${Date.now()}`;
      const slug = (params.startupData.name || 'my-startup')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

      const newStartup: Startup = {
        id: stpId,
        ownerId: newId,
        name: params.startupData.name || 'Campus Venture',
        slug,
        logoUrl: params.startupData.logoUrl || 'https://images.pexels.com/photos/256514/pexels-photo-256514.jpeg?auto=compress&cs=tinysrgb&w=200',
        coverUrl: params.startupData.coverUrl || 'https://images.pexels.com/photos/3183150/pexels-photo-3183150.jpeg?auto=compress&cs=tinysrgb&w=1200',
        tagline: params.startupData.tagline || 'Student-founded startup on campus.',
        description: params.startupData.description || 'Campus venture building technology and design services.',
        category: params.startupData.category || 'Development',
        college: params.college,
        teamSize: params.startupData.teamSize || 2,
        website: params.startupData.website || '',
        contactWhatsapp: params.contactWhatsapp,
        contactEmail: params.contactEmail || params.email,
        contactInstagram: params.contactInstagram,
        showContact: params.showContact ?? true,
        isVerified: params.isVerified ?? true,
        rating: 5.0,
        reviewCount: 0,
        servicesCount: 0,
        productsCount: 0,
        createdAt: new Date().toISOString().split('T')[0],
      };

      setStartups(prev => [newStartup, ...prev]);
    }

    return { error: null, user: newUser };
  }, []);

  // ─── Looking For System Methods ───
  const addLookingForRequest = useCallback(async (req: Partial<StartupLookingFor>): Promise<{ error: string | null; id?: string }> => {
    const newId = req.id || `lf-${Date.now()}`;
    const targetStartup = startups.find(s => s.id === req.startupId) || startups[0];
    const newReq: StartupLookingFor = {
      id: newId,
      startupId: targetStartup?.id || 'b1111111-1111-4111-b111-111111111111',
      startupName: targetStartup?.name || req.startupName || 'Campus Startup',
      startupSlug: targetStartup?.slug || req.startupSlug || 'campus-startup',
      startupLogo: targetStartup?.logoUrl || req.startupLogo || 'https://images.pexels.com/photos/256514/pexels-photo-256514.jpeg?auto=compress&cs=tinysrgb&w=200',
      startupCollege: targetStartup?.college || req.startupCollege || 'Main Campus',
      startupCategory: targetStartup?.category || req.startupCategory || 'Startup',
      isStartupVerified: targetStartup?.isVerified ?? true,
      type: req.type || 'co-founder',
      title: req.title || 'Looking For Collaborators',
      description: req.description || '',
      skillsNeeded: req.skillsNeeded || [],
      compensationType: req.compensationType || 'unpaid-collab',
      compensationDetails: req.compensationDetails || '',
      timeCommitment: req.timeCommitment || 'Flexible',
      locationType: req.locationType || 'hybrid',
      campus: req.campus || targetStartup?.college || 'Campus Quad',
      status: 'open',
      createdAt: new Date().toISOString().split('T')[0],
      responseCount: 0,
      contactWhatsapp: req.contactWhatsapp || targetStartup?.contactWhatsapp || currentUser?.contactWhatsapp,
      contactEmail: req.contactEmail || targetStartup?.contactEmail || currentUser?.contactEmail || currentUser?.email,
      contactInstagram: req.contactInstagram || targetStartup?.contactInstagram || currentUser?.contactInstagram,
      showContact: req.showContact ?? true,
    };
    setLookingForRequests(prev => [newReq, ...prev.filter(r => r.id !== newReq.id)]);
    return { error: null, id: newId };
  }, [startups, currentUser]);

  const updateLookingForRequest = useCallback(async (id: string, updates: Partial<StartupLookingFor>) => {
    setLookingForRequests(prev => prev.map(r => r.id === id ? { ...r, ...updates } : r));
  }, []);

  const deleteLookingForRequest = useCallback(async (id: string) => {
    setLookingForRequests(prev => prev.filter(r => r.id !== id));
  }, []);

  const addLookingForResponse = useCallback(async (res: Partial<LookingForResponse>): Promise<{ error: string | null; id?: string }> => {
    const newId = res.id || `lfr-${Date.now()}`;
    const newRes: LookingForResponse = {
      id: newId,
      requestId: res.requestId || '',
      startupId: res.startupId || '',
      startupName: res.startupName || '',
      applicantId: res.applicantId || currentUser?.id || 'anon',
      applicantName: res.applicantName || currentUser?.name || 'Campus Student',
      applicantEmail: res.applicantEmail || currentUser?.contactEmail || currentUser?.email || 'student@campus.edu',
      applicantWhatsapp: res.applicantWhatsapp || currentUser?.contactWhatsapp,
      applicantInstagram: res.applicantInstagram || currentUser?.contactInstagram,
      applicantAvatar: res.applicantAvatar || currentUser?.avatar || 'https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg?auto=compress&cs=tinysrgb&w=300',
      applicantCollege: res.applicantCollege || currentUser?.college || 'University',
      applicantMajor: res.applicantMajor || currentUser?.department || 'Student',
      roleOrPitch: res.roleOrPitch || '',
      portfolioUrl: res.portfolioUrl || '',
      status: 'pending',
      createdAt: new Date().toISOString().split('T')[0],
    };
    setLookingForResponses(prev => [newRes, ...prev]);
    setLookingForRequests(prev => prev.map(r => r.id === res.requestId ? { ...r, responseCount: (r.responseCount || 0) + 1 } : r));
    return { error: null, id: newId };
  }, [currentUser]);

  const updateLookingForResponseStatus = useCallback(async (id: string, status: LookingForResponse['status']) => {
    setLookingForResponses(prev => prev.map(r => r.id === id ? { ...r, status } : r));
  }, []);

  return (
    <AppContext.Provider value={{
      isAuthed, authLoading, currentUser, loginAsDemoFounder,
      signIn, signUp, signOut, resetPassword, deleteAccount, updateProfile,
      verificationStatus, submitVerification,
      products, addProduct, updateProductTransactionStatus, deleteProduct,
      wantedRequests, addWantedRequest, deleteWantedRequest,
      offers, makeOffer, respondToOffer,
      blockedUsers, blockUser, unblockUser,
      favouriteProducts, favouriteSellers, savedPosts,
      toggleProductFavourite, toggleSellerFavourite, togglePostSave,
      following, toggleFollow,
      conversations, sendMessage, startConversation,
      notifications, markNotificationRead, markAllNotificationsRead, unreadNotificationCount,
      posts, togglePostLike, addComment,
      // Campus marketplace
      startups,
      services,
      listings,
      orders,
      sellerLedger,
      quotes,
      orderNotes,
      reviews,
      // Looking For
      lookingForRequests,
      lookingForResponses,
      addLookingForRequest,
      updateLookingForRequest,
      deleteLookingForRequest,
      addLookingForResponse,
      updateLookingForResponseStatus,
      getStartupBySlug,
      getListingById,
      addListing,
      updateListingStatus,
      toggleListingAvailability,
      updateListingCapacity,
      deleteListing,
      createOrder,
      updateOrderStatus,
      delayOrder,
      cancelOrder,
      openDispute,
      addOrderNote,
      refreshOrders,
      addReview,
      createStartup,
      updateStartupPaymentDetails,
      registerCampusUser,
      getProfileById,
      fetchProfilesByIds,
      searchProfiles,
      fetchCreators,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
