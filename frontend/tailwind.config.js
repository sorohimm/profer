/** @type {import('tailwindcss').Config} */
export default {
    content: ['./src/**/*.{html,js,jsx,ts,tsx}', './index.html'],
    theme: {
        extend: {
            colors: {
                // Dark Forest / Gray-Green theme
                linear: {
                    bg: '#080c0a',
                    'bg-subtle': '#060908',
                    surface: '#0d1210',
                    'surface-hover': '#141a17',
                    'surface-elevated': '#1a211e',
                    border: 'rgba(120, 160, 140, 0.08)',
                    'border-subtle': 'rgba(120, 160, 140, 0.05)',
                    'border-hover': 'rgba(120, 160, 140, 0.15)',
                },
                // Profile type colors - harmonized with gray-green
                profile: {
                    heap: '#a78bfa',
                    cpu: '#fbbf24',
                    goroutine: '#34d399',
                    block: '#f472b6',
                    mutex: '#22d3ee',
                    allocs: '#818cf8',
                },
                accent: {
                    primary: '#3ecf8e',      // Mint Green
                    'primary-hover': '#2eb87a',
                    'primary-muted': 'rgba(62, 207, 142, 0.12)',
                    warning: '#eab308',      // Yellow for anomalies
                    'warning-muted': 'rgba(234, 179, 8, 0.15)',
                    success: '#22c55e',      // Bright Green for OK status
                    'success-muted': 'rgba(34, 197, 94, 0.15)',
                    error: '#f43f5e',
                    'error-muted': 'rgba(244, 63, 94, 0.15)',
                },
                text: {
                    primary: '#e8ede9',
                    secondary: '#9ca89f',
                    muted: '#5c6660',
                    disabled: '#3d4541',
                },
            },
            fontFamily: {
                sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
                mono: ['JetBrains Mono', 'Geist Mono', 'SF Mono', 'Consolas', 'monospace'],
            },
            fontSize: {
                '2xs': ['0.6875rem', {lineHeight: '1rem'}],
            },
            borderRadius: {
                DEFAULT: '8px',
            },
            boxShadow: {
                'glow-green': '0 0 20px rgba(62, 207, 142, 0.2)',
                'glow-green-lg': '0 0 40px rgba(62, 207, 142, 0.25)',
                'card': '0 1px 3px rgba(0, 0, 0, 0.5)',
                'card-hover': '0 4px 12px rgba(0, 0, 0, 0.6)',
            },
            animation: {
                'fade-in': 'fadeIn 200ms ease-out forwards',
                'fade-in-up': 'fadeInUp 200ms ease-out forwards',
                'scale-in': 'scaleIn 200ms ease-out forwards',
                'pulse-subtle': 'pulseSubtle 2s ease-in-out infinite',
                'slide-in-right': 'slideInRight 200ms ease-out forwards',
                'slide-out-right': 'slideOutRight 150ms ease-in forwards',
            },
            keyframes: {
                fadeIn: {
                    '0%': {opacity: '0'},
                    '100%': {opacity: '1'},
                },
                fadeInUp: {
                    '0%': {opacity: '0', transform: 'translateY(8px)'},
                    '100%': {opacity: '1', transform: 'translateY(0)'},
                },
                scaleIn: {
                    '0%': {opacity: '0', transform: 'scale(0.98)'},
                    '100%': {opacity: '1', transform: 'scale(1)'},
                },
                pulseSubtle: {
                    '0%, 100%': {opacity: '1'},
                    '50%': {opacity: '0.6'},
                },
                slideInRight: {
                    '0%': {transform: 'translateX(100%)'},
                    '100%': {transform: 'translateX(0)'},
                },
                slideOutRight: {
                    '0%': {transform: 'translateX(0)'},
                    '100%': {transform: 'translateX(100%)'},
                },
            },
            transitionDuration: {
                DEFAULT: '200ms',
            },
            transitionTimingFunction: {
                DEFAULT: 'cubic-bezier(0.4, 0, 0.2, 1)',
            },
        },
    },
    plugins: [],
};
