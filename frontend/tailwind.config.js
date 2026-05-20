/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                mibot: {
                    primary: '#3b82f6',
                    dark: '#0f172a',
                }
            }
        },
    },
    plugins: [],
}