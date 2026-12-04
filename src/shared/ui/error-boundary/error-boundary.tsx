'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';

import { Button } from '../button';
import { H1, Text } from '../text';

interface Props {
	children: ReactNode;
	fallback?: ReactNode;
}

interface State {
	hasError: boolean;
	error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
	constructor(props: Props) {
		super(props);
		this.state = {
			hasError: false,
			error: null,
		};
	}

	static getDerivedStateFromError(error: Error): State {
		return {
			hasError: true,
			error,
		};
	}

	componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
		console.error('ErrorBoundary caught an error:', error, errorInfo);
	}

	render(): ReactNode {
		if (this.state.hasError) {
			if (this.props.fallback) {
				return this.props.fallback;
			}
			return (
				<div className="flex min-h-screen items-center justify-center bg-background p-6">
					<div className="max-w-md rounded-lg bg-card p-8 text-center text-card-foreground shadow-lg">
						<div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-status-failed">
							<TriangleAlert
								aria-hidden="true"
								className="size-8 text-status-failed-foreground"
							/>
						</div>
						<H1 className="mb-2 text-2xl font-bold">Something went wrong</H1>
						<Text size="md" variant="secondary" className="mb-6">
							An error occurred. Please try refreshing the page.
						</Text>
						{process.env.NODE_ENV === 'development' && this.state.error && (
							<details className="mb-4 rounded bg-muted p-4 text-left">
								<summary className="cursor-pointer font-semibold text-foreground">
									Error details
								</summary>
								<pre className="mt-2 overflow-auto text-xs text-destructive-text">
									{this.state.error.toString()}
								</pre>
							</details>
						)}
						<Button
							type="button"
							size="xl"
							rounded="lg"
							onClick={() => window.location.reload()}
						>
							Reload page
						</Button>
					</div>
				</div>
			);
		}
		return this.props.children;
	}
}
