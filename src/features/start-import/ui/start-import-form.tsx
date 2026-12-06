'use client';

import type { JSX } from 'react';
import { Controller } from 'react-hook-form';

import { Button, Input, Label, Text } from '@/shared/ui';

import { useStartImportForm } from '../model';

export function StartImportForm(): JSX.Element {
	const { control, errors, formError, onSubmit, isLoading } =
		useStartImportForm();

	return (
		<form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
			{/* TODO(generated): one Controller per schema field, each with its Label, aria-invalid and its error linked by aria-describedby; the submit label. */}
			<Controller
				name="name"
				control={control}
				render={({ field }) => (
					<div className="flex flex-col gap-2">
						<Label htmlFor="start-import-name">Name</Label>
						<Input
							id="start-import-name"
							aria-invalid={Boolean(errors.name)}
							aria-describedby={
								errors.name ? 'start-import-name-error' : undefined
							}
							{...field}
						/>
						{errors.name ? (
							<Text
								id="start-import-name-error"
								size="sm"
								className="text-destructive-text"
							>
								{errors.name.message}
							</Text>
						) : null}
					</div>
				)}
			/>
			{formError ? (
				<Text role="alert" size="sm" className="text-destructive-text">
					{formError}
				</Text>
			) : null}
			<Button type="submit" disabled={isLoading}>
				Submit
			</Button>
		</form>
	);
}
