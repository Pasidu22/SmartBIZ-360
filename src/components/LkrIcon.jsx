import React from 'react';

const LkrIcon = ({ size = 24, className = "" }) => {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
        >
            <text
                x="50%"
                y="50%"
                dy=".35em"
                textAnchor="middle"
                fontSize="9"
                fontWeight="bold"
                fill="currentColor"
                stroke="none"
            >
                LKR
            </text>
            <circle cx="12" cy="12" r="11" />
        </svg>
    );
};

export default LkrIcon;
