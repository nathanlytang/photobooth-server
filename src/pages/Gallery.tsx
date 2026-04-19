import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import Lightbox from '../components/Lightbox';

interface ShareData {
  shareId: string;
  shareUrl: string;
  eventName?: string | null;
  createdAt: string;
  photoCount: number;
  photos: { filename: string; capturedAt?: string }[];
}

export default function Gallery() {
  const { shareId } = useParams<{ shareId: string }>();
  const [share, setShare] = useState<ShareData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!shareId) return;

    fetch(`/api/shares/${shareId}`)
      .then((res) => {
        if (!res.ok) throw new Error('Not found');
        return res.json();
      })
      .then((data) => {
        setShare(data);
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, [shareId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <div className="w-8 h-8 border-2 border-stone-300 border-t-stone-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !share) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <div className="text-center px-6 max-w-md">
          <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-stone-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-stone-300" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" />
            </svg>
          </div>
          <h1 className="text-2xl font-semibold text-stone-800" style={{ fontFamily: 'var(--font-serif)' }}>
            Gallery Not Found
          </h1>
          <p className="mt-3 text-stone-400 leading-relaxed">
            This gallery may have expired or the link may be incorrect. Please check the URL and try again.
          </p>
        </div>
      </div>
    );
  }

  const formattedDate = new Date(share.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Header */}
      <header className="pt-16 pb-12 px-6 text-center">
        <p className="text-xs font-medium tracking-[0.25em] uppercase text-stone-400 mb-4">
          Your Photos
        </p>
        <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-stone-800" style={{ fontFamily: 'var(--font-serif)' }}>
          {share.eventName || 'Photo Gallery'}
        </h1>
        <p className="mt-3 text-stone-400">
          {formattedDate} &middot; {share.photoCount} {share.photoCount === 1 ? 'photo' : 'photos'}
        </p>

        {/* Download all */}
        {share.photos.length > 0 && (
          <a
            href={`/api/shares/${shareId}/download`}
            className="inline-flex items-center gap-2.5 mt-8 px-7 py-3 rounded-full bg-stone-800 hover:bg-stone-900 text-white text-sm font-medium tracking-wide transition-colors shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            Download All
          </a>
        )}
      </header>

      {/* Photo grid */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
        {share.photos.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-stone-400 text-lg">Photos are being uploaded. Check back shortly.</p>
          </div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
            {share.photos.map((photo, index) => (
              <div
                key={photo.filename}
                className="break-inside-avoid cursor-pointer group"
                onClick={() => setLightboxIndex(index)}
              >
                <div className="relative overflow-hidden rounded-lg bg-stone-100">
                  <img
                    src={`/api/shares/${shareId}/photos/${photo.filename}/thumb`}
                    alt={`Photo ${index + 1}`}
                    className="w-full block transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors duration-300" />
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="py-8 text-center border-t border-stone-100">
        <p className="text-xs text-stone-300 tracking-wide">
          Powered by Photobooth
        </p>
      </footer>

      {/* Lightbox */}
      {lightboxIndex !== null && share.photos.length > 0 && (
        <Lightbox
          photos={share.photos}
          shareId={shareId!}
          currentIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onPrev={() => setLightboxIndex((lightboxIndex - 1 + share.photos.length) % share.photos.length)}
          onNext={() => setLightboxIndex((lightboxIndex + 1) % share.photos.length)}
        />
      )}
    </div>
  );
}
