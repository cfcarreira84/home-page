'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence, useInView } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '../context/LanguageContext';
import { translations } from '../context/translations';

const SLIDE_DURATION = 8000;

interface HeroSlideData {
    id: number;
    title: string;
    description: string;
    buttonText: string;
    poster: string;
    video: string;
    videoMobile: string;
    videoMp4: string;
    videoMobileMp4: string;
    maskPath: string;
}

const slides: HeroSlideData[] = [
    {
        id: 1,
        title: "AI Profiler",
        description: "Diagnóstico contextualizado cruzando o escopo do seu projeto com a minha experiência",
        buttonText: "Conhecer Trajetória",
        poster: "/footages/ai-profiler-1080p-202608271650-poster.webp",
        video: "/footages/ai-profiler-1080p-202608271650.webm",
        videoMobile: "/footages/ai-profiler-1080p-202608271650-mobile.webm",
        videoMp4: "/footages/ai-profiler-1080p-202608271650.mp4",
        videoMobileMp4: "/footages/ai-profiler-1080p-202608271650-mobile.mp4",
        maskPath: "M 300 0 C 134.316406 0 0 134.316406 0 300 C 0 465.683594 134.316406 600 300 600 C 465.683594 600 600 465.683594 600 300 C 600 134.316406 465.683594 0 300 0 Z M 300 0"
    },
    {
        id: 2,
        title: "Lean Ops",
        description: "Cockpit comercial com IA que capta, qualifica e prevê receita a custo zero.",
        buttonText: "Explorar Case Study",
        poster: "/footages/lean-ops-1080p-202608242219-poster.webp",
        video: "/footages/lean-ops-1080p-202608242219.webm",
        videoMobile: "/footages/lean-ops-1080p-202608242219-mobile.webm",
        videoMp4: "/footages/lean-ops-1080p-202608242219.mp4",
        videoMobileMp4: "/footages/lean-ops-1080p-202608242219-mobile.mp4",
        maskPath: "M 14.25 93.75 L 391.304688 93.75 C 506.5625 93.75 600 186.089844 600 300 C 600 413.910156 506.5625 506.25 391.304688 506.25 L 14.25 506.25 C 6.378906 506.25 0 499.871094 0 492 L 0 108 C 0 100.128906 6.378906 93.75 14.25 93.75 Z M 14.25 93.75"
    },
    {
        id: 3,
        title: "AI SDR",
        description: "Vendas autônomas via WhatsApp a custo < 1% da receita gerada",
        buttonText: "EM BREVE",
        poster: "/footages/sdr-ai-1080p-202608242215-poster.webp",
        video: "/footages/sdr-ai-1080p-202608242215.webm",
        videoMobile: "/footages/sdr-ai-1080p-202608242215-mobile.webm",
        videoMp4: "/footages/sdr-ai-1080p-202608242215.mp4",
        videoMobileMp4: "/footages/sdr-ai-1080p-202608242215-mobile.mp4",
        maskPath: "M 10.5 97.960938 L 589.5 97.960938 C 592.027344 97.960938 594.414062 99.121094 595.972656 101.113281 C 597.53125 103.101562 598.085938 105.699219 597.476562 108.152344 L 502.523438 491.847656 C 501.039062 497.835938 495.667969 502.039062 489.5 502.039062 L 110.5 502.039062 C 104.332031 502.039062 98.960938 497.835938 97.476562 491.847656 L 2.523438 108.152344 C 1.914062 105.699219 2.46875 103.101562 4.027344 101.113281 C 5.585938 99.121094 7.972656 97.960938 10.5 97.960938 Z M 10.5 97.960938"
    },
    {
        id: 4,
        title: "Executive BI",
        description: "Atribuição real de ROI unificando mídia, receita e margem",
        buttonText: "EM BREVE",
        poster: "/footages/executive-bi-1080p-202608242218-poster.webp",
        video: "/footages/executive-bi-1080p-202608242218.webm",
        videoMobile: "/footages/executive-bi-1080p-202608242218-mobile.webm",
        videoMp4: "/footages/executive-bi-1080p-202608242218.mp4",
        videoMobileMp4: "/footages/executive-bi-1080p-202608242218-mobile.mp4",
        maskPath: "M 35.480469 251.566406 C 52.933594 272.554688 52.96875 328.246094 35.613281 349.316406 C 13.789062 375.808594 0.71875 409.699219 0.71875 446.546875 C 0.71875 531.640625 69.648438 600 153.8125 600 C 190.851562 600 224.75 586.972656 251.226562 565.214844 C 272.347656 547.855469 328.375 547.855469 349.496094 565.210938 C 375.972656 586.972656 409.875 600 446.921875 600 C 531.085938 600 600 531.640625 600 446.546875 C 600 409.425781 586.523438 375.304688 564.332031 348.726562 C 546.894531 327.847656 546.894531 272.867188 564.304688 251.964844 C 586.511719 225.300781 600 190.988281 600 153.453125 C 600 69.09375 531.085938 0 446.921875 0 C 410.195312 0 376.691406 12.738281 350.351562 34.0625 C 328.910156 51.421875 270.746094 51.226562 249.304688 33.871094 C 223.105469 12.664062 189.695312 0 153.078125 0 C 68.914062 0 0 69.09375 0 153.453125 C 0 190.796875 13.355469 224.960938 35.480469 251.566406 Z M 35.480469 251.566406"
    },
    {
        id: 5,
        title: "High-Ticket Sales",
        description: "GTM de luxo com elevação de 33% no ticket médio em vendas 100% digitais",
        buttonText: "EM BREVE",
        poster: "/footages/high-ticket-sales-1080p-202608242220-poster.webp",
        video: "/footages/high-ticket-sales-1080p-202608242220.webm",
        videoMobile: "/footages/high-ticket-sales-1080p-202608242220-mobile.webm",
        videoMp4: "/footages/high-ticket-sales-1080p-202608242220.mp4",
        videoMobileMp4: "/footages/high-ticket-sales-1080p-202608242220-mobile.mp4",
        maskPath: "M 300 0 C 134.316406 0 0 134.316406 0 300 C 0 465.683594 134.316406 600 300 600 C 465.683594 600 600 465.683594 600 300 C 600 134.316406 465.683594 0 300 0 Z M 300 0"
    }
];

function HeroSlideItem({
    slide,
    index,
    isActive,
    isInView,
    exitScale,
    onAction,
    localizedTitle,
    localizedDesc,
    localizedBtn,
}: {
    slide: HeroSlideData;
    index: number;
    isActive: boolean;
    isInView: boolean;
    exitScale: number;
    onAction: () => void;
    localizedTitle: string;
    localizedDesc: string;
    localizedBtn: string;
}) {
    const videoRef = useRef<HTMLVideoElement>(null);

    // Pausa o vídeo imediatamente quando o slide sai de cena ou quando a seção sai da viewport
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        if (!isActive || !isInView) {
            video.pause();
        } else {
            video.play().catch(() => {});
        }
    }, [isActive, isInView]);

    return (
        <motion.div
            className="absolute inset-0 flex flex-col items-center justify-center text-center px-4"
            style={{
                WebkitMask: `url(#mask-${slide.id})`,
                mask: `url(#mask-${slide.id})`,
                willChange: 'opacity',
            }}
            variants={{
                enter: { zIndex: 10, pointerEvents: "auto", opacity: 1 },
                exit: {
                    zIndex: 20,
                    pointerEvents: "none",
                    opacity: 0,
                    transition: { duration: 0.25, delay: 0.72, ease: "easeOut" },
                },
            }}
            initial="enter"
            animate="enter"
            exit="exit"
        >
            <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
                <defs>
                    <mask id={`mask-${slide.id}`}>
                        <rect x="-50vw" y="-50vh" width="200vw" height="200vh" fill="white" />
                        <motion.g
                            variants={{
                                enter: { scale: 0, rotate: 0, x: "50vw", y: "50vh" },
                                exit: {
                                    scale: exitScale,
                                    rotate: 90,
                                    x: "50vw",
                                    y: "50vh",
                                    transition: { duration: 0.95, ease: [0.76, 0, 0.24, 1] },
                                },
                            }}
                        >
                            <path
                                d={slide.maskPath}
                                fill="black"
                                transform="translate(-300, -300)"
                            />
                        </motion.g>
                    </mask>
                </defs>
            </svg>

            <div className="absolute inset-0 -z-10 bg-black">
                <video
                    ref={videoRef}
                    poster={slide.poster}
                    autoPlay={isActive}
                    loop
                    muted
                    playsInline
                    preload={isActive ? "auto" : "metadata"}
                    className="absolute inset-0 w-full h-full object-cover"
                >
                    <source src={slide.video} type="video/webm" media="(min-width: 601px), (min-aspect-ratio: 5/9)" />
                    <source src={slide.videoMobile} type="video/webm" />
                    <source src={slide.videoMp4} type="video/mp4" media="(min-width: 601px), (min-aspect-ratio: 5/9)" />
                    <source src={slide.videoMobileMp4} type="video/mp4" />
                </video>
                <div className="absolute inset-0 bg-black/50" />
            </div>

            <div className="relative z-10 w-full flex flex-col items-center px-[4vw]">
                {isActive ? (
                    <h1
                        className="text-white font-display font-normal tracking-[-0.03em] leading-[1.05] mb-[12px] text-center"
                        style={{ fontSize: 'clamp(56px, 12vw, 110px)' }}
                    >
                        {localizedTitle}
                    </h1>
                ) : (
                    <div
                        aria-hidden="true"
                        className="text-white font-display font-normal tracking-[-0.03em] leading-[1.05] mb-[12px] text-center"
                        style={{ fontSize: 'clamp(56px, 12vw, 110px)' }}
                    >
                        {localizedTitle}
                    </div>
                )}
                <p
                    className="text-white/90 font-sans font-normal mb-[56px] max-md:mb-[40px] text-center whitespace-normal max-w-[90%] max-md:max-w-[95vw] leading-[1.4]"
                    style={{ fontSize: 'clamp(16px, 2vw, 20px)' }}
                >
                    {localizedDesc}
                </p>
                <button
                    onClick={onAction}
                    disabled={index !== 0 && index !== 1}
                    className={`px-10 py-4 bg-white text-black font-sans font-medium rounded-[100px] transition-colors duration-200 text-[16px] ${
                        index === 0 || index === 1
                            ? 'hover:bg-[#111111] hover:text-white cursor-pointer'
                            : 'opacity-60 cursor-not-allowed'
                    }`}
                >
                    {localizedBtn}
                </button>
            </div>
        </motion.div>
    );
}

export default function HeroSlider() {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [exitScale, setExitScale] = useState(9);
    const isTransitioningRef = useRef(false);
    const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const sectionRef = useRef<HTMLElement>(null);
    const isInView = useInView(sectionRef, { amount: 0.1 });
    const router = useRouter();
    const { lang } = useLanguage();
    const t = translations[lang].hero;

    // Escala proporcional real à diagonal da viewport (substitui scale: 150)
    useEffect(() => {
        const updateScale = () => {
            const diag = Math.hypot(window.innerWidth, window.innerHeight);
            setExitScale(Math.max(5, Math.ceil(diag / 210)));
        };
        updateScale();
        window.addEventListener('resize', updateScale, { passive: true });
        return () => window.removeEventListener('resize', updateScale);
    }, []);

    const changeSlide = useCallback((computeNext: (prev: number) => number) => {
        if (isTransitioningRef.current) return;
        isTransitioningRef.current = true;
        if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = setTimeout(() => {
            isTransitioningRef.current = false;
        }, 980);
        setCurrentIndex(computeNext);
    }, []);

    const nextSlide = useCallback(() => {
        changeSlide((prev) => (prev + 1) % slides.length);
    }, [changeSlide]);

    const prevSlide = useCallback(() => {
        changeSlide((prev) => (prev - 1 + slides.length) % slides.length);
    }, [changeSlide]);

    const goToSlide = useCallback((i: number) => {
        if (i === currentIndex) return;
        changeSlide(() => i);
    }, [currentIndex, changeSlide]);

    useEffect(() => {
        if (!isInView) return;
        const timer = setInterval(nextSlide, SLIDE_DURATION);
        return () => clearInterval(timer);
    }, [currentIndex, isInView, nextSlide]);

    useEffect(() => {
        return () => {
            if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
        };
    }, []);

    const nextIndex = (currentIndex + 1) % slides.length;
    const nextSlideData = slides[nextIndex];

    return (
        <section ref={sectionRef} id="experimentos" className="relative w-full h-screen bg-[#0b0b0b] overflow-hidden flex flex-col justify-end pb-12">

            {/* Preloader proativo do próximo slide (zero latência na transição sem decodificar vários vídeos juntos) */}
            {isInView && nextSlideData && (
                <video
                    key={`preload-${nextSlideData.id}`}
                    aria-hidden="true"
                    poster={nextSlideData.poster}
                    muted
                    playsInline
                    preload="auto"
                    className="absolute w-0 h-0 opacity-0 pointer-events-none"
                >
                    <source src={nextSlideData.video} type="video/webm" media="(min-width: 601px), (min-aspect-ratio: 5/9)" />
                    <source src={nextSlideData.videoMobile} type="video/webm" />
                    <source src={nextSlideData.videoMp4} type="video/mp4" media="(min-width: 601px), (min-aspect-ratio: 5/9)" />
                    <source src={nextSlideData.videoMobileMp4} type="video/mp4" />
                </video>
            )}

            <AnimatePresence
                initial={false}
                onExitComplete={() => {
                    isTransitioningRef.current = false;
                    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
                }}
            >
                {slides.map((slide, index) => (
                    index === currentIndex && (
                        <HeroSlideItem
                            key={slide.id}
                            slide={slide}
                            index={index}
                            isActive={index === currentIndex}
                            isInView={isInView}
                            exitScale={exitScale}
                            localizedTitle={t[`slide${slide.id}` as keyof typeof t]?.title || slide.title}
                            localizedDesc={t[`slide${slide.id}` as keyof typeof t]?.description || slide.description}
                            localizedBtn={t[`slide${slide.id}` as keyof typeof t]?.btn || slide.buttonText}
                            onAction={() => {
                                if (index === 0) {
                                    document.getElementById('sandbox')?.scrollIntoView({ behavior: 'smooth' });
                                } else if (index === 1) {
                                    router.push(lang !== 'pt' ? `/lean-ops?lang=${lang}` : '/lean-ops');
                                }
                            }}
                        />
                    )
                ))}
            </AnimatePresence>

            {/* Controles do Slider (Bottom Center) */}
            <div className="relative z-30 w-full flex items-center justify-center gap-6 mt-auto">
                <button
                    onClick={prevSlide}
                    aria-label="Slide anterior"
                    className="w-12 h-12 rounded-full border border-white/20 flex items-center justify-center text-white hover:bg-white/10 transition-colors duration-150 cursor-pointer"
                >
                    <ChevronLeft size={20} strokeWidth={1.5} />
                </button>

                {/* Indicadores de Paginação com Timer Progressivo (GPU scaleX) */}
                <div className="flex items-center gap-2">
                    {slides.map((_, i) => (
                        <button
                            key={i}
                            type="button"
                            aria-label={`Slide ${i + 1}`}
                            onClick={() => goToSlide(i)}
                            className={`relative h-[6px] rounded-full overflow-hidden transition-all duration-300 cursor-pointer ${
                                i === currentIndex ? 'w-16 bg-white/20' : 'w-2 bg-white/40 hover:bg-white/60'
                            }`}
                        >
                            {i === currentIndex && isInView && (
                                <motion.div
                                    className="absolute inset-0 bg-white origin-left"
                                    initial={{ scaleX: 0 }}
                                    animate={{ scaleX: 1 }}
                                    transition={{ duration: SLIDE_DURATION / 1000, ease: "linear" }}
                                    key={`progress-${currentIndex}`}
                                />
                            )}
                        </button>
                    ))}
                </div>

                <button
                    onClick={nextSlide}
                    aria-label="Próximo slide"
                    className="w-12 h-12 rounded-full border border-white/20 flex items-center justify-center text-white hover:bg-white/10 transition-colors duration-150 cursor-pointer"
                >
                    <ChevronRight size={20} strokeWidth={1.5} />
                </button>
            </div>

        </section>
    );
}
