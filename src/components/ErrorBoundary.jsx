import React from 'react';
import { useRouteError } from 'react-router-dom';

const ErrorBoundary = () => {
    const error = useRouteError();
    console.error("ErrorBoundary caught an error:", error);

    return (
        <div className="flex flex-col items-center justify-center h-full bg-red-50 p-6 rounded-xl text-center">
            <div className="bg-red-100 p-4 rounded-full mb-4">
                <span className="text-4xl">⚠️</span>
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Oops! Something went wrong.</h2>
            <p className="text-gray-600 mb-6 max-w-md">
                We encountered an unexpected error. Please try refreshing the page or contact support if the problem persists.
            </p>

            <div className="bg-white p-4 rounded-lg border border-red-200 text-left w-full max-w-lg overflow-auto max-h-48 mb-6">
                <p className="font-mono text-sm text-red-600 font-bold mb-1">
                    {error.name}: {error.message}
                </p>
                {error.stack && (
                    <pre className="text-xs text-gray-500 whitespace-pre-wrap">
                        {error.stack}
                    </pre>
                )}
            </div>

            <button
                onClick={() => window.location.reload()}
                className="px-6 py-3 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 transition-colors shadow-lg shadow-red-200"
            >
                Refresh Page
            </button>
        </div>
    );
};

export default ErrorBoundary;
