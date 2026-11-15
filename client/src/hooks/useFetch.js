import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../services/api.js';

/** Runs an async loader whenever deps change; ignores stale responses. */
export function useFetch(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, loading: enabled, error: '' });
  const seq = useRef(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const run = useCallback(async ({ silent = false } = {}) => {
    const id = ++seq.current;
    if (!silent) setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await loaderRef.current();
      if (id === seq.current) setState({ data, loading: false, error: '' });
    } catch (err) {
      if (id === seq.current) setState((s) => ({ data: silent ? s.data : null, loading: false, error: getErrorMessage(err) }));
    }
  }, []);

  useEffect(() => {
    if (enabled) run();
    else setState({ data: null, loading: false, error: '' });
    return () => { seq.current++; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  return { ...state, reload: run, setData: (updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })) };
}
