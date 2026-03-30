import React, { useState, useEffect, useRef } from 'react';
import { auth, db } from './firebase';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { collection, addDoc, query, onSnapshot, serverTimestamp, orderBy, deleteDoc, doc, getDocFromServer } from 'firebase/firestore';
import { Upload, Image as ImageIcon, Sliders, Save, LogOut, Trash2, Download, Crop, Check, X } from 'lucide-react';

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if(error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration. ");
    }
  }
}
testConnection();

// Error Handling Helper
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface FilterState {
  brightness: number;
  contrast: number;
  grayscale: number;
}

interface SavedImage {
  id: string;
  userId: string;
  imageData: string;
  filters: FilterState;
  createdAt: any;
  name: string;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState;
  public props: ErrorBoundaryProps;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.props = props;
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let errorMessage = this.state.error?.message || "An unexpected error occurred.";
      try {
        const parsed = JSON.parse(errorMessage);
        if (parsed.error) {
          errorMessage = parsed.error;
        }
      } catch (e) {
        // Not a JSON string, keep original message
      }

      return (
        <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-4 text-neutral-100">
          <div className="bg-neutral-900 border border-red-900/50 p-6 rounded-2xl max-w-md w-full text-center">
            <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-red-500 text-2xl">â</span>
            </div>
            <h2 className="text-xl font-bold mb-2">Something went wrong</h2>
            <p className="text-neutral-400 mb-6 text-sm">
              {errorMessage}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="bg-neutral-800 text-white px-6 py-2 rounded-full text-sm font-medium hover:bg-neutral-700 transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function AppWrapper() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<'editor' | 'gallery'>('editor');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-neutral-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 font-sans selection:bg-blue-500/30">
      <header className="border-b border-neutral-800 bg-neutral-900/50 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg">
              <ImageIcon className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">PixelForge</h1>
          </div>
          
          {user ? (
            <div className="flex items-center gap-6">
              <nav className="flex items-center gap-1 bg-neutral-800/50 p-1 rounded-lg">
                <button
                  onClick={() => setActiveTab('editor')}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    activeTab === 'editor' ? 'bg-neutral-700 text-white shadow-sm' : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  Editor
                </button>
                <button
                  onClick={() => setActiveTab('gallery')}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    activeTab === 'gallery' ? 'bg-neutral-700 text-white shadow-sm' : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  Gallery
                </button>
              </nav>
              <div className="flex items-center gap-3 border-l border-neutral-800 pl-6">
                <img src={user.photoURL || ''} alt="User" className="w-8 h-8 rounded-full ring-2 ring-neutral-800" />
                <button
                  onClick={handleLogout}
                  className="text-neutral-400 hover:text-red-400 transition-colors p-2 rounded-md hover:bg-neutral-800"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={handleLogin}
              className="bg-white text-black px-5 py-2 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!user ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="bg-neutral-900 p-6 rounded-2xl mb-6 shadow-xl border border-neutral-800">
              <Sliders className="w-12 h-12 text-blue-500" />
            </div>
            <h2 className="text-4xl font-bold tracking-tight mb-4">Edit Photos Like a Pro</h2>
            <p className="text-neutral-400 max-w-lg mb-8 text-lg">
              Upload your images, apply professional filters, and save your edits securely to the cloud. Sign in to get started.
            </p>
            <button
              onClick={handleLogin}
              className="bg-blue-600 text-white px-8 py-3 rounded-full font-medium hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/20"
            >
              Get Started
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'editor' ? <Editor user={user} /> : <Gallery user={user} />}
          </>
        )}
      </main>
    </div>
  );
}

function Editor({ user }: { user: User }) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [filters, setFilters] = useState<FilterState>({
    brightness: 100,
    contrast: 100,
    grayscale: 0,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  
  // Crop state
  const [isCropping, setIsCropping] = useState(false);
  const [cropStart, setCropStart] = useState<{x: number, y: number} | null>(null);
  const [cropCurrent, setCropCurrent] = useState<{x: number, y: number} | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (image && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Set canvas dimensions to match image, but scale down if too large
      const MAX_WIDTH = 1200;
      const MAX_HEIGHT = 1200;
      let width = image.width;
      let height = image.height;

      if (width > height) {
        if (width > MAX_WIDTH) {
          height *= MAX_WIDTH / width;
          width = MAX_WIDTH;
        }
      } else {
        if (height > MAX_HEIGHT) {
          width *= MAX_HEIGHT / height;
          height = MAX_HEIGHT;
        }
      }

      canvas.width = width;
      canvas.height = height;

      // Apply filters
      ctx.filter = `brightness(${filters.brightness}%) contrast(${filters.contrast}%) grayscale(${filters.grayscale}%)`;
      ctx.drawImage(image, 0, 0, width, height);
    }
  }, [image, filters]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = () => {
        setImage(img);
        setFilters({ brightness: 100, contrast: 100, grayscale: 0 });
        setSaveSuccess(false);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!canvasRef.current || !user) return;
    
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      // Compress image to ensure it fits in Firestore (1MB limit)
      const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.8);
      
      if (dataUrl.length > 900000) {
        throw new Error("Image is too large to save. Please try a smaller image.");
      }

      const path = `users/${user.uid}/images`;
      await addDoc(collection(db, path), {
        userId: user.uid,
        imageData: dataUrl,
        filters,
        createdAt: serverTimestamp(),
        name: fileName || 'Untitled Image',
      });
      
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/images`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.9);
    const link = document.createElement('a');
    link.download = `edited-${fileName || 'image.jpg'}`;
    link.href = dataUrl;
    link.click();
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isCropping) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setCropStart({ x, y });
    setCropCurrent({ x, y });
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isCropping || !isDragging || !cropStart) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setCropCurrent({ x, y });
  };

  const handleMouseUp = () => {
    if (!isCropping) return;
    setIsDragging(false);
  };

  const applyCrop = () => {
    if (!cropStart || !cropCurrent || !canvasRef.current || !image) return;
    
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const sx = Math.min(cropStart.x, cropCurrent.x) * scaleX;
    const sy = Math.min(cropStart.y, cropCurrent.y) * scaleY;
    const sw = Math.abs(cropCurrent.x - cropStart.x) * scaleX;
    const sh = Math.abs(cropCurrent.y - cropStart.y) * scaleY;

    if (sw === 0 || sh === 0) {
      setIsCropping(false);
      setCropStart(null);
      setCropCurrent(null);
      return;
    }

    const imageScaleX = image.width / canvas.width;
    const imageScaleY = image.height / canvas.height;

    const sourceX = sx * imageScaleX;
    const sourceY = sy * imageScaleY;
    const sourceW = sw * imageScaleX;
    const sourceH = sh * imageScaleY;

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = sourceW;
    tempCanvas.height = sourceH;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(image, sourceX, sourceY, sourceW, sourceH, 0, 0, sourceW, sourceH);

    const newImageUrl = tempCanvas.toDataURL('image/png');
    const newImg = new window.Image();
    newImg.onload = () => {
      setImage(newImg);
      setIsCropping(false);
      setCropStart(null);
      setCropCurrent(null);
    };
    newImg.src = newImageUrl;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2 flex flex-col">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden flex-grow min-h-[500px] flex items-center justify-center relative shadow-sm">
          {!image ? (
            <div className="text-center p-8">
              <div className="w-16 h-16 bg-neutral-800 rounded-full flex items-center justify-center mx-auto mb-4">
                <Upload className="w-8 h-8 text-neutral-400" />
              </div>
              <h3 className="text-lg font-medium mb-2">Upload an Image</h3>
              <p className="text-neutral-500 mb-6 max-w-xs mx-auto">
                Drag and drop an image here, or click to select a file from your device.
              </p>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="bg-white text-black px-6 py-2.5 rounded-full font-medium hover:bg-neutral-200 transition-colors"
              >
                Select Image
              </button>
            </div>
          ) : (
            <div className="relative w-full h-full flex items-center justify-center p-4 bg-neutral-950/50">
              <div 
                className="relative inline-block max-w-full max-h-[70vh]"
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                style={{ cursor: isCropping ? 'crosshair' : 'default' }}
              >
                <canvas
                  ref={canvasRef}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-2xl block"
                />
                {isCropping && cropStart && cropCurrent && (
                  <div 
                    style={{
                      position: 'absolute',
                      left: Math.min(cropStart.x, cropCurrent.x),
                      top: Math.min(cropStart.y, cropCurrent.y),
                      width: Math.abs(cropCurrent.x - cropStart.x),
                      height: Math.abs(cropCurrent.y - cropStart.y),
                      border: '2px solid #3b82f6',
                      backgroundColor: 'rgba(59, 130, 246, 0.2)',
                      pointerEvents: 'none'
                    }}
                  />
                )}
              </div>
              
              {!isCropping ? (
                <div className="absolute top-4 right-4 flex gap-2">
                  <button
                    onClick={() => setIsCropping(true)}
                    className="bg-neutral-900/80 backdrop-blur text-white p-2 rounded-full hover:bg-blue-500/80 transition-colors"
                    title="Crop Image"
                  >
                    <Crop className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setImage(null)}
                    className="bg-neutral-900/80 backdrop-blur text-white p-2 rounded-full hover:bg-red-500/80 transition-colors"
                    title="Remove Image"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="absolute top-4 right-4 flex gap-2">
                  <button
                    onClick={applyCrop}
                    className="bg-green-600/90 backdrop-blur text-white px-3 py-1.5 rounded-full hover:bg-green-500 transition-colors flex items-center gap-1 text-sm font-medium"
                  >
                    <Check className="w-4 h-4" /> Apply
                  </button>
                  <button
                    onClick={() => {
                      setIsCropping(false);
                      setCropStart(null);
                      setCropCurrent(null);
                    }}
                    className="bg-neutral-600/90 backdrop-blur text-white px-3 py-1.5 rounded-full hover:bg-neutral-500 transition-colors flex items-center gap-1 text-sm font-medium"
                  >
                    <X className="w-4 h-4" /> Cancel
                  </button>
                </div>
              )}
            </div>
          )}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImageUpload}
            accept="image/*"
            className="hidden"
          />
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 flex flex-col h-fit sticky top-24 shadow-sm">
        <div className="flex items-center gap-2 mb-6 pb-4 border-b border-neutral-800">
          <Sliders className="w-5 h-5 text-blue-500" />
          <h2 className="text-lg font-semibold">Adjustments</h2>
        </div>

        <div className="space-y-6 flex-grow">
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <label className="font-medium text-neutral-300">Brightness</label>
              <span className="text-neutral-500 font-mono">{filters.brightness}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="200"
              value={filters.brightness}
              onChange={(e) => setFilters({ ...filters, brightness: Number(e.target.value) })}
              className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
              disabled={!image}
            />
          </div>

          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <label className="font-medium text-neutral-300">Contrast</label>
              <span className="text-neutral-500 font-mono">{filters.contrast}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="200"
              value={filters.contrast}
              onChange={(e) => setFilters({ ...filters, contrast: Number(e.target.value) })}
              className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
              disabled={!image}
            />
          </div>

          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <label className="font-medium text-neutral-300">Grayscale</label>
              <span className="text-neutral-500 font-mono">{filters.grayscale}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={filters.grayscale}
              onChange={(e) => setFilters({ ...filters, grayscale: Number(e.target.value) })}
              className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
              disabled={!image}
            />
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-neutral-800 flex gap-3">
          <button
            onClick={handleDownload}
            disabled={!image}
            className="flex-1 bg-neutral-800 text-white py-3 rounded-xl font-medium hover:bg-neutral-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            Download
          </button>
          <button
            onClick={handleSave}
            disabled={!image || isSaving}
            className={`flex-1 py-3 rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${
              saveSuccess 
                ? 'bg-green-600 text-white hover:bg-green-700' 
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving...' : saveSuccess ? 'Saved!' : 'Save to Cloud'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Gallery({ user }: { user: User }) {
  const [images, setImages] = useState<SavedImage[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const path = `users/${user.uid}/images`;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const imgData: SavedImage[] = [];
      snapshot.forEach((doc) => {
        imgData.push({ id: doc.id, ...doc.data() } as SavedImage);
      });
      setImages(imgData);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user.uid]);

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${user.uid}/images`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/images/${id}`);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (images.length === 0) {
    return (
      <div className="text-center py-24 bg-neutral-900 border border-neutral-800 rounded-2xl">
        <ImageIcon className="w-12 h-12 text-neutral-600 mx-auto mb-4" />
        <h3 className="text-xl font-medium mb-2">No saved images yet</h3>
        <p className="text-neutral-500">Go to the Editor tab to upload and save your first image.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
      {images.map((img) => (
        <div key={img.id} className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden group">
          <div className="aspect-square relative bg-neutral-950 flex items-center justify-center p-4">
            <img 
              src={img.imageData} 
              alt={img.name} 
              className="max-w-full max-h-full object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
              <a 
                href={img.imageData} 
                download={`edited-${img.name}`}
                className="bg-white text-black p-2 rounded-full hover:bg-neutral-200 transition-colors"
                title="Download"
              >
                <Download className="w-4 h-4" />
              </a>
              <button 
                onClick={() => handleDelete(img.id)}
                className="bg-red-500 text-white p-2 rounded-full hover:bg-red-600 transition-colors"
                title="Delete"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="p-4">
            <h4 className="font-medium truncate text-sm mb-1" title={img.name}>{img.name}</h4>
            <div className="flex gap-2 text-xs text-neutral-500 font-mono">
              <span>B:{img.filters.brightness}%</span>
              <span>C:{img.filters.contrast}%</span>
              <span>G:{img.filters.grayscale}%</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
