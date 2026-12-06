'use client';

import { useDispatch, useSelector } from 'react-redux';

import type { RootState } from './root-reducer';
import type { AppDispatch } from './store';

/**
 * Typed `useDispatch` / `useSelector` for `src/app` only. Lower layers can't
 * import upward: they use `useSelector` with each slice's own selectors
 * (`docs/PATTERNS.md` → Redux slices).
 */
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
