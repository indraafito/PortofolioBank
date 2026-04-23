# PortofolioBank

A modern portfolio management application built with React, TanStack Router, and Supabase.

## Features

- User authentication with Supabase
- CV parsing with AI integration (requires setup)
- Modern React with TypeScript
- Tailwind CSS for styling
- Cloudflare Pages deployment

## Setup

1. Install dependencies:
   `ash
   bun install
   `

2. Copy environment variables:
   `ash
   cp .env.example .env
   `

3. Configure Supabase and AI service in .env

4. Run development server:
   `ash
   bun run dev
   `

## Project Structure

`
├── config/           # Configuration files
├── public/           # Static assets
├── src/
│   ├── assets/       # App assets
│   ├── components/   # Reusable components
│   │   ├── site/     # Site-specific components
│   │   └── ui/       # UI components
│   ├── hooks/        # Custom hooks
│   ├── integrations/ # External integrations
│   ├── lib/          # Utility libraries
│   ├── routes/       # Route components
│   └── utils/        # Utility functions
├── supabase/         # Supabase configuration
└── README.md
`

## Scripts

- un run dev - Start development server
- un run build - Build for production
- un run lint - Run ESLint
- un run format - Format code with Prettier
