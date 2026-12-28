import { useLayoutEffect, useState } from 'react';

// Hoogte van de kopbalk; wat plakt, plakt daaronder.
export function useHeaderHeight() {
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const bar = document.querySelector('header');
    if (!bar) return undefined;
    const ro = new ResizeObserver(() => setHeight(bar.offsetHeight));
    ro.observe(bar);
    setHeight(bar.offsetHeight);
    return () => ro.disconnect();
  }, []);
  return height;
}
