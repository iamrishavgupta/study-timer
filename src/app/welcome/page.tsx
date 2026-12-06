"use client";

import * as React from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Headphones,
  Image as ImageIcon,
  ListTodo,
  Smartphone,
  Timer,
} from "lucide-react";
import { StudyWatchLogo } from "@/components/brand/StudyWatchLogo";
import { Button } from "@/components/ui/button";
import { WALLPAPERS } from "@/lib/wallpapers";

gsap.registerPlugin(ScrollTrigger);

export default function WelcomePage() {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [previewRunning, setPreviewRunning] = React.useState(false);
  const [previewSecs, setPreviewSecs] = React.useState(25 * 60);

  React.useEffect(() => {
    if (!previewRunning) return undefined;
    const id = window.setInterval(() => {
      setPreviewSecs((s) => (s > 0 ? s - 1 : 25 * 60));
    }, 1000);
    return () => window.clearInterval(id);
  }, [previewRunning]);

  React.useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return undefined;

    const lenis = new Lenis({
      duration: 1.15,
      smoothWheel: true,
    });

    const onLenisScroll = () => ScrollTrigger.update();
    lenis.on("scroll", onLenisScroll);

    const tickerFn = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickerFn);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      gsap.from("[data-hero-reveal]", {
        opacity: 0,
        y: 26,
        duration: 0.8,
        stagger: 0.1,
        ease: "power3.out",
      });

      gsap.utils.toArray<HTMLElement>("[data-scroll-card]").forEach((card) => {
        gsap.from(card, {
          opacity: 0,
          y: 28,
          duration: 0.7,
          ease: "power2.out",
          scrollTrigger: {
            trigger: card,
            start: "top 84%",
            once: true,
          },
        });
      });
    }, containerRef);

    return () => {
      ctx.revert();
      gsap.ticker.remove(tickerFn);
      lenis.off("scroll", onLenisScroll);
      lenis.destroy();
    };
  }, []);

  const mins = String(Math.floor(previewSecs / 60)).padStart(2, "0");
  const secs = String(previewSecs % 60).padStart(2, "0");

  return (
    <div ref={containerRef} className="min-h-dvh bg-[#090C0F] text-[#F4F5F2]">
      {/* Floating minimal topbar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090C0F]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-3.5">
          <Link href="/" className="flex shrink-0 items-center">
            <StudyWatchLogo variant="pill" showTagline={false} markClassName="size-7 sm:size-8" />
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button asChild size="sm" variant="ghost" className="px-2.5 sm:px-3">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm" className="px-3">
              <Link href="/">
                <span className="sm:hidden">Focus</span>
                <span className="hidden sm:inline">Open Focus Room</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden px-4 py-12 sm:px-6 sm:py-24">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          aria-hidden="true"
        >
          <img
            src="/bg/7.png"
            alt=""
            className="h-full w-full object-cover blur-md"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#090C0F]/70 via-[#090C0F]/80 to-[#090C0F]" />
        </div>

        <div className="relative z-10 mx-auto max-w-5xl text-center">
          <div
            data-hero-reveal
            className="mx-auto mb-6 flex justify-center"
          >
            <StudyWatchLogo variant="full" className="h-14 sm:h-20" />
          </div>
          <h1
            data-hero-reveal
            className="text-3xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl"
          >
            A calm, atmospheric workspace built for deep study.
          </h1>
          <p
            data-hero-reveal
            className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#9CA6AD] sm:text-lg"
          >
            Combine fullscreen study scenes, timestamp-accurate Pomodoro &amp; stopwatch timers, multi-track ambient soundscapes, and Linear-inspired study analytics — synced seamlessly across devices.
          </p>

          <div
            data-hero-reveal
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <Button asChild size="lg">
              <Link href="/">
                Start studying now
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/atmosphere">Explore Atmosphere Studio</Link>
            </Button>
          </div>

          {/* Interactive Live Timer Preview */}
          <div
            data-hero-reveal
            className="glass-panel-elevated mx-auto mt-14 max-w-2xl rounded-3xl p-8 text-center"
          >
            <p className="text-xs font-medium text-[#9CA6AD]">Interactive Preview · Deep Focus</p>
            <div className="tabular-nums mt-3 text-6xl font-light tracking-tight text-white sm:text-7xl">
              {mins}:{secs}
            </div>
            <div className="mt-5 flex justify-center gap-2">
              <Button size="sm" onClick={() => setPreviewRunning((r) => !r)}>
                {previewRunning ? "Pause preview" : "Start preview"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPreviewRunning(false);
                  setPreviewSecs(25 * 60);
                }}
              >
                Reset
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Timer,
              title: "Precision Timers",
              desc: "Stopwatch, Pomodoro, custom countdowns, Zen mode, and Picture-in-Picture mini timer powered by timestamp recovery.",
            },
            {
              icon: Headphones,
              title: "12-Channel Sound Mixer",
              desc: "Layer rain, café, ocean, forest, fireplace, keyboard, and brown/pink/white noise offline or connect YouTube Music.",
            },
            {
              icon: ListTodo,
              title: "Study Planner & Calendar",
              desc: "Drag-and-drop scheduling, task-linked time tracking, recurring tasks, and exam syllabus preparation.",
            },
            {
              icon: BarChart3,
              title: "Factual Insights",
              desc: "Weekly charts, subject breakdowns, hourly rhythm, and a GitHub-style study activity heatmap with zero fake metrics.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                data-scroll-card
                className="glass-panel rounded-2xl p-6"
              >
                <div className="mb-4 flex size-10 items-center justify-center rounded-xl bg-[#C8E6D5]/15 text-[#C8E6D5]">
                  <Icon className="size-5" />
                </div>
                <h2 className="text-base font-semibold">{item.title}</h2>
                <p className="mt-2 text-xs leading-relaxed text-[#9CA6AD]">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Atmosphere Gallery Strip */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div data-scroll-card className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E7C5A4]">
              <ImageIcon className="size-3.5" />
              Atmosphere Studio
            </p>
            <h2 className="mt-1 text-2xl font-semibold sm:text-3xl">
              21 curated study rooms with adaptive color palettes
            </h2>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/atmosphere">Browse all atmospheres</Link>
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {WALLPAPERS.slice(0, 6).map((wp) => (
            <div
              key={wp.id}
              data-scroll-card
              className="glass-panel overflow-hidden rounded-2xl"
            >
              <img
                src={wp.src}
                alt={wp.name}
                loading="lazy"
                className="aspect-video w-full object-cover"
              />
              <div className="flex items-center justify-between p-4">
                <div>
                  <p className="text-sm font-semibold">{wp.name}</p>
                  <p className="text-xs text-[#9CA6AD]">{wp.category}</p>
                </div>
                <span
                  className="size-3 rounded-full"
                  style={{ backgroundColor: wp.accentHex }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Mobile & Offline PWA Callout */}
      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <div
          data-scroll-card
          className="glass-panel-elevated grid items-center gap-6 rounded-3xl p-8 md:grid-cols-2"
        >
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#B8ADE3]">
              <Smartphone className="size-4" />
              Installable Progressive Web App
            </div>
            <h2 className="text-2xl font-semibold">
              Native-grade focus on desktop, tablet, and mobile.
            </h2>
            <ul className="space-y-2 text-xs text-[#9CA6AD]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-[#C8E6D5]" />
                Works offline with IndexedDB + Service Worker asset caching
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-[#C8E6D5]" />
                Guest mode lets you start immediately without registration
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-[#C8E6D5]" />
                Safe guest-to-account merge preserves every recorded session
              </li>
            </ul>
            <Button asChild>
              <Link href="/">Launch Study Watch</Link>
            </Button>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0E1114] p-5 text-center">
            <StudyWatchLogo variant="mark" markClassName="mx-auto mb-2 size-11" />
            <p className="text-xs text-[#9CA6AD]">Ready in one click</p>
            <p className="mt-2 text-lg font-semibold text-white">Find your focus.</p>
            <p className="mt-1 text-xs text-[#9CA6AD]">
              Ctrl/Cmd + K opens the Raycast-inspired command bar from any screen.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
