"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SearchBox({ initial }: { initial: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  return (
    <form
      role="search"
      action="/search"
      method="get"
      onSubmit={(e) => {
        e.preventDefault();
        const q = value.trim();
        router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
      }}
      className="flex items-center gap-3 border-b border-ink focus-within:border-olive"
    >
      <Search size={20} strokeWidth={1.5} aria-hidden />
      <label htmlFor="search-q" className="sr-only">
        Search products
      </label>
      <input
        id="search-q"
        name="q"
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={100}
        placeholder="Search products"
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent py-4 text-xl outline-none placeholder:text-ink-2/60"
      />
      <button type="submit" className="text-micro uppercase tracking-[0.12em]">
        Search
      </button>
    </form>
  );
}
