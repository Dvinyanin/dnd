import { useEffect, useState } from 'react';

type LoadedImage = {
  url: string;
  element: HTMLImageElement | null;
};

export function useImage(url: string) {
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);

  useEffect(() => {
    const element = new Image();
    element.onload = () => setLoaded({ url, element });
    element.onerror = () => setLoaded({ url, element: null });
    element.src = url;
    return () => {
      element.onload = null;
      element.onerror = null;
    };
  }, [url]);

  const current = loaded?.url === url ? loaded : null;
  return {
    image: current?.element ?? null,
    failed: current !== null && current.element === null,
  };
}
