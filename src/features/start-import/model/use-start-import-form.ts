'use client';

import { useState } from 'react';
import { type Control, type FieldErrors, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { API_ERROR_CODES } from '@/shared/config';
import { applyServerFieldErrors } from '@/shared/lib';
import { useIdempotencyKey } from '@/shared/lib/hooks';
import type { Result } from '@/shared/types';

import {
	startImportDefaultValues,
	startImportSchema,
	type StartImportValues,
} from './start-import.schema';

const HANDLED_CODES = [API_ERROR_CODES.VALIDATION_FAILED];

// TODO(generated): delete this placeholder and call the entity's mutation hook in its place, e.g. `const { createX, isLoading } = useCreateX({ handledCodes: HANDLED_CODES });` from `@/entities/<entity>`.
function usePlaceholderMutation(_options: { handledCodes: readonly string[] }) {
	return {
		submit: async (
			values: StartImportValues & { idempotencyKey: string },
		): Promise<Result<StartImportValues>> => ({ ok: true, data: values }),
		isLoading: false,
	};
}

interface UseStartImportFormResult {
	control: Control<StartImportValues>;
	errors: FieldErrors<StartImportValues>;
	formError: string | null;
	onSubmit: () => void;
	isLoading: boolean;
}

export function useStartImportForm(): UseStartImportFormResult {
	const {
		control,
		handleSubmit,
		reset,
		setError,
		formState: { errors },
	} = useForm<StartImportValues>({
		resolver: zodResolver(startImportSchema),
		defaultValues: startImportDefaultValues,
		mode: 'onTouched',
	});
	const [formError, setFormError] = useState<string | null>(null);
	// TODO(generated): keep the key only if this form starts work (POST /jobs, POST /pipelines); otherwise delete it and its reset() calls.
	const idempotencyKey = useIdempotencyKey();
	const { submit, isLoading } = usePlaceholderMutation({
		handledCodes: HANDLED_CODES,
	});

	const onSubmit = handleSubmit(async (values) => {
		setFormError(null);
		const result = await submit({
			...values,
			idempotencyKey: idempotencyKey.get(),
		});

		if (!result.ok) {
			const { error } = result;
			if (error.code === API_ERROR_CODES.IDEMPOTENCY_KEY_REUSED) {
				idempotencyKey.reset();
			}
			if (error.code === API_ERROR_CODES.VALIDATION_FAILED) {
				const unplaced = applyServerFieldErrors(setError, error.details);
				setFormError(unplaced.length > 0 ? unplaced.join(' ') : null);
			}
			return;
		}

		idempotencyKey.reset();
		// TODO(generated): the success copy (a toast from @/shared/ui), then reset or redirect.
		reset();
	});

	return { control, errors, formError, onSubmit, isLoading };
}
