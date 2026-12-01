import { useCallback, useEffect, useState } from 'react';
import { NAV, type Route } from './nav';

function read(): Route {
  const h = window.location.hash.replace(/^#\/?/, '').split('?')[0] as Route;
  return NAV.some((n) => n.route === h) ? h : 'dashboard';
}

export function useHashRoute(): [Route, (r: Route) => void] {
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((r: Route) => {
    window.location.hash = `/${r}`;
  }, []);
  return [route, go];
}
