
import { useState } from 'react';

const navLinks = [
  { name: 'Home', href: '#' },
  { name: 'Features', href: '#features' },
  { name: 'Pricing', href: '#pricing' },
  { name: 'About', href: '#about' },
];

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-[rgb(64,20,87)]/15 bg-white/85 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <div className="flex-shrink-0">
            <a
              href="#"
              className="text-xl font-bold tracking-tight text-[rgb(64,20,87)]"
            >
              BrandLogo
            </a>
          </div>

          {/* Desktop Navigation */}
          <div className="hidden md:flex md:items-center md:space-x-8">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                className="text-sm font-medium text-gray-700 transition-colors hover:text-[rgb(64,20,87)]"
              >
                {link.name}
              </a>
            ))}
            <a
              href="#login"
              className="rounded-lg bg-[rgb(64,20,87)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[rgb(85,28,115)]"
            >
              Get Started
            </a>
          </div>

          {/* Mobile Menu Button */}
          <div className="flex md:hidden">
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              aria-expanded={isOpen}
              aria-label="Toggle navigation menu"
              className="inline-flex items-center justify-center rounded-md p-2 text-gray-700 hover:bg-[rgb(64,20,87)]/10 hover:text-[rgb(64,20,87)] focus:outline-none"
            >
              {isOpen ? (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {isOpen && (
        <div className="border-t border-[rgb(64,20,87)]/15 bg-white md:hidden">
          <div className="space-y-1 px-4 pt-2 pb-4">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={() => setIsOpen(false)}
                className="block rounded-md px-3 py-2 text-base font-medium text-gray-700 hover:bg-[rgb(64,20,87)]/10 hover:text-[rgb(64,20,87)]"
              >
                {link.name}
              </a>
            ))}
            <a
              href="#login"
              onClick={() => setIsOpen(false)}
              className="mt-2 block w-full rounded-lg bg-[rgb(64,20,87)] px-4 py-2 text-center text-base font-medium text-white hover:bg-[rgb(85,28,115)]"
            >
              Get Started
            </a>
          </div>
        </div>
      )}
    </nav>
  );
}
