'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Paperclip, Download, MessageCircle, Mic, Sparkles, RotateCcw } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { translations } from '../context/translations';
import { SUPABASE_SANDBOX_URL, SUPABASE_SANDBOX_ANON_KEY } from '../context/site';

interface AgentTerminalProps {
    theme?: { bg: string, text: string, shape1: string, shape2: string };
    hideChips?: boolean;
    customPlaceholder?: string;
    customBadge?: string;
    customTitle?: React.ReactNode;
    customSubtitle?: React.ReactNode;
    showWhatsAppButton?: boolean;
    id?: string;
    className?: string;
}

export interface AIProfilerResponse {
    analise_fit: string;
    cases_relacionados: string[];
    mensagem_conclusao: string;
}

const REQUEST_TIMEOUT_MS = 20000;

export default function AgentTerminal({
    theme,
    hideChips = false,
    customPlaceholder,
    customBadge,
    customTitle,
    customSubtitle,
    showWhatsAppButton = false,
    id = "sandbox",
    className = ""
}: AgentTerminalProps) {
    const { lang } = useLanguage();
    const t = translations[lang].terminal;
    const currentChips = t.chips;
    const defaultPlaceholder = customPlaceholder || t.defaultPlaceholder;

    const [scopeText, setScopeText] = useState('');
    const [activeChipId, setActiveChipId] = useState<number | null>(null);
    const activeChipText = activeChipId !== null ? currentChips.find(c => c.id === activeChipId)?.text : undefined;
    const placeholder = activeChipText || defaultPlaceholder;

    const [status, setStatus] = useState<'idle' | 'analyzing' | 'done' | 'error'>('idle');
    const [aiResponse, setAiResponse] = useState<AIProfilerResponse | null>(null);
    const [isListening, setIsListening] = useState(false);
    const [isExtracting, setIsExtracting] = useState(false);

    const pdfRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const abortControllerRef = useRef<AbortController | null>(null);

    useEffect(() => {
        return () => {
            abortControllerRef.current?.abort();
        };
    }, []);

    const relatedCases = (aiResponse?.cases_relacionados ?? [])
        .map((item) => item.trim())
        .filter(Boolean);

    const handleDownloadPDF = async () => {
        if (!pdfRef.current) return;
        try {
            const html2pdf = (await import('html2pdf.js')).default;
            const opt = {
                margin: 0,
                filename: t.pdf.filename,
                image: { type: 'jpeg' as const, quality: 0.98 },
                html2canvas: { scale: 2, useCORS: true, scrollY: 0 },
                jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const },
                pagebreak: { mode: ['css', 'legacy'] as ('css' | 'legacy')[] }
            };
            await html2pdf().set(opt).from(pdfRef.current).save();
        } catch (error) {
            console.error('Erro ao gerar PDF:', error);
            alert(t.pdfErrorAlert);
        }
    };

    const handleChipClick = (chipId: number, text: string) => {
        if (activeChipId === chipId) {
            setActiveChipId(null);
            if (scopeText === text) {
                setScopeText('');
            }
        } else {
            setActiveChipId(chipId);
            setScopeText(text);
        }
    };

    const handleResetAnalysis = () => {
        abortControllerRef.current?.abort();
        setStatus('idle');
        setAiResponse(null);
    };

    const handleRunSimulation = async () => {
        if (status === 'analyzing' || isExtracting) return;

        const selectedChipText = activeChipId !== null ? currentChips.find(c => c.id === activeChipId)?.text : '';
        const promptValue = (scopeText || selectedChipText || '').trim();
        if (!promptValue) return;

        abortControllerRef.current?.abort();
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

        setStatus('analyzing');
        try {
            const endpoint = `${SUPABASE_SANDBOX_URL}/functions/v1/ai-profiler`;
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };
            if (SUPABASE_SANDBOX_ANON_KEY) {
                headers['apikey'] = SUPABASE_SANDBOX_ANON_KEY;
                headers['Authorization'] = `Bearer ${SUPABASE_SANDBOX_ANON_KEY}`;
            }

            const res = await fetch(endpoint, {
                method: 'POST',
                headers,
                signal: controller.signal,
                body: JSON.stringify({
                    prompt: promptValue,
                    lang,
                    source: id,
                    chipId: activeChipId,
                })
            });

            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }

            const data = (await res.json()) as Partial<AIProfilerResponse>;
            if (
                !data ||
                typeof data.analise_fit !== 'string' ||
                !Array.isArray(data.cases_relacionados) ||
                typeof data.mensagem_conclusao !== 'string'
            ) {
                throw new Error('Malformed AI Profiler payload');
            }

            setAiResponse({
                analise_fit: data.analise_fit,
                cases_relacionados: data.cases_relacionados,
                mensagem_conclusao: data.mensagem_conclusao,
            });
            setStatus('done');
        } catch (error) {
            console.error('Simulation error:', error);
            setStatus('error');
        } finally {
            clearTimeout(timeoutId);
            if (abortControllerRef.current === controller) {
                abortControllerRef.current = null;
            }
        }
    };

    const handleVoiceInput = () => {
        if (scopeText.trim().length > 0) {
            const userConfirmed = window.confirm(t.voiceConfirm);
            if (!userConfirmed) return;
        }

        const win = window as unknown as {
            SpeechRecognition?: new () => SpeechRecognitionLike;
            webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        };
        const SpeechRecognition = win.SpeechRecognition || win.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert(t.voiceUnsupported);
            return;
        }

        setScopeText("");

        const recognition = new SpeechRecognition();
        recognition.lang = lang === 'pt' ? 'pt-BR' : lang === 'zh' ? 'zh-CN' : 'en-US';
        recognition.interimResults = true;

        recognition.onstart = () => setIsListening(true);

        recognition.onresult = (event) => {
            const transcript = Array.from(event.results)
                .map((result) => result[0].transcript)
                .join('');
            setScopeText(transcript);
        };

        recognition.onerror = (event) => {
            console.error("Erro no reconhecimento de voz:", event.error);
            setIsListening(false);
        };

        recognition.onend = () => setIsListening(false);

        recognition.start();
    };

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setIsExtracting(true);

        try {
            if (file.type === 'text/plain') {
                const text = await file.text();
                setScopeText(text);
            } else if (file.type === 'application/pdf') {
                const pdfjsLib = await import('pdfjs-dist');
                pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

                const arrayBuffer = await file.arrayBuffer();
                const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
                let fullText = '';
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const textContent = await page.getTextContent();
                    const pageText = textContent.items
                        .map((item) => ('str' in item ? item.str : ''))
                        .join(' ');
                    fullText += pageText + ' \n';
                }
                setScopeText(fullText.trim());
            } else if (file.type.startsWith('image/')) {
                const Tesseract = (await import('tesseract.js')).default;
                const ocrLang = lang === 'pt' ? 'por' : lang === 'zh' ? 'chi_sim' : 'eng';
                const result = await Tesseract.recognize(file, ocrLang);
                setScopeText(result.data.text.trim());
            } else {
                alert(t.unsupportedFileAlert);
            }
        } catch (error) {
            console.error('Erro na extração:', error);
            alert(t.fileReadErrorAlert);
        } finally {
            setIsExtracting(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    return (
        <section id={id} className={`relative w-full py-[80px] px-[4vw] pb-[160px] max-md:pb-[100px] max-md:px-0 flex flex-col items-center light-section ${className}`}>

            <div className="max-w-[900px] w-full text-center mx-auto mb-[48px] max-md:px-[6vw]">
                <p className="font-sans text-[13px] font-bold text-[#111111] uppercase tracking-[0.05em] mb-[32px]">
                    {customBadge || t.defaultBadge}
                </p>
                <h2 className="font-display font-medium text-[clamp(36px,4.5vw,56px)] leading-[1.1] tracking-[-0.02em] text-[#111111] mb-[32px]">
                    {customTitle || t.defaultTitle}
                </h2>
                <div className="font-sans font-normal text-[clamp(20px,2.2vw,26px)] leading-[1.4] text-[#111111] max-md:text-[18px]">
                    {customSubtitle || (
                        <p>
                            {t.defaultSubtitle}
                        </p>
                    )}
                </div>
            </div>

            {/* Prompt Bar (Chips) */}
            {!hideChips && (
                <AnimatePresence>
                    {status === 'idle' && (
                        <motion.div
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="flex flex-wrap justify-center gap-[12px] mb-[40px] max-w-[1000px] w-full max-md:flex-nowrap max-md:overflow-x-auto max-md:px-[6vw] max-md:justify-start max-md:scrollbar-hide max-md:pb-2"
                            style={{ WebkitOverflowScrolling: 'touch' }}
                        >
                            {currentChips.map((chip) => (
                                <motion.button
                                    key={chip.id}
                                    type="button"
                                    whileHover={{ scale: 1.03, y: -1 }}
                                    whileTap={{ scale: 0.97 }}
                                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                                    onClick={() => handleChipClick(chip.id, chip.text)}
                                    style={
                                        activeChipId === chip.id
                                            ? { backgroundColor: theme?.text || '#111111', color: '#fff', borderColor: theme?.text || '#111111' }
                                            : { color: '#111111', borderColor: '#111111' }
                                    }
                                    className={`shrink-0 rounded-[100px] text-[16px] max-md:text-[13px] max-md:px-[20px] max-md:py-[10px] font-medium uppercase transition-colors duration-200 border px-[24px] py-[12px] cursor-pointer ${activeChipId !== chip.id ? 'bg-transparent hover:bg-black/5' : ''}`}
                                >
                                    {chip.label}
                                </motion.button>
                            ))}
                        </motion.div>
                    )}
                </AnimatePresence>
            )}

            {/* Sandbox Terminal (GPU Compositor-only, sem filter blur nem prop layout) */}
            <div className="w-full max-w-[900px] bg-white/40 backdrop-blur-lg border border-white/70 rounded-[24px] max-md:rounded-[16px] max-md:w-[calc(100%-12vw)] shadow-[0_12px_40px_rgba(0,0,0,0.06)] flex flex-col overflow-hidden relative z-10 min-h-[420px] max-md:min-h-[340px]">
                <AnimatePresence mode="wait">
                    {status === 'idle' && (
                        <motion.div
                            key="idle"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="flex flex-col flex-1"
                        >
                            <textarea
                                value={scopeText}
                                onChange={(e) => {
                                    setScopeText(e.target.value);
                                    if (activeChipId !== null) setActiveChipId(null);
                                }}
                                placeholder={placeholder}
                                className="w-full flex-1 min-h-[240px] max-md:min-h-[180px] p-[32px] max-md:p-[24px] border-none outline-none resize-none font-sans text-[18px] max-md:text-[16px] leading-[1.5] text-[#111111] bg-transparent placeholder:text-[#555555] placeholder:opacity-90"
                            />

                            <div className="flex justify-between items-center p-[16px_32px] max-md:p-[16px_24px] bg-white/25 border-t border-white/40">
                                <div className="flex items-center gap-4">
                                    <input
                                        type="file"
                                        accept=".pdf,.txt,image/png,image/jpeg,image/jpg"
                                        ref={fileInputRef}
                                        onChange={handleFileUpload}
                                        className="hidden"
                                    />
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        type="button"
                                        title={t.attachText}
                                        aria-label={t.attachText}
                                        disabled={isExtracting}
                                        className="bg-transparent border-none text-[#666666] hover:text-[#111111] cursor-pointer flex items-center justify-center w-12 h-12 rounded-full hover:bg-black/5 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {isExtracting ? (
                                            <span className="w-5 h-5 border-2 border-[#666666] border-t-transparent rounded-full animate-spin"></span>
                                        ) : (
                                            <Paperclip size={24} />
                                        )}
                                    </button>

                                    <button
                                        onClick={handleVoiceInput}
                                        type="button"
                                        title={t.audioText}
                                        aria-label={t.audioText}
                                        disabled={isExtracting}
                                        className={`bg-transparent border-none flex items-center justify-center w-12 h-12 rounded-full transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed ${
                                            isListening
                                                ? 'text-red-500 bg-red-500/10 animate-pulse'
                                                : isExtracting
                                                    ? 'text-[#666666]'
                                                    : 'text-[#666666] hover:text-[#111111] hover:bg-black/5 cursor-pointer'
                                        }`}
                                    >
                                        <Mic size={24} />
                                    </button>
                                </div>

                                <div className="flex items-center gap-3">
                                    {showWhatsAppButton && (
                                        <a
                                            href={`https://wa.me/5511994787501?text=${encodeURIComponent(t.whatsappCaseMsg)}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            title={t.whatsappCaseTitle}
                                            className="w-14 h-14 rounded-full bg-white text-[#111111] border border-black/15 flex items-center justify-center transition-transform duration-150 hover:bg-black/5 hover:scale-[1.05] cursor-pointer shadow-sm"
                                        >
                                            <MessageCircle size={24} />
                                        </a>
                                    )}

                                    <button
                                        type="button"
                                        onClick={handleRunSimulation}
                                        title={t.runText}
                                        aria-label={t.runText}
                                        disabled={(!scopeText.trim() && activeChipId === null) || isExtracting}
                                        style={(scopeText.trim() || activeChipId !== null) ? { backgroundColor: theme?.text, color: '#fff', borderColor: 'transparent' } : {}}
                                        className={`bg-[#111111] text-white w-14 h-14 rounded-full flex items-center justify-center transition-all duration-150 ${
                                            (!scopeText.trim() && activeChipId === null) || isExtracting
                                                ? 'opacity-50 cursor-not-allowed'
                                                : 'hover:opacity-85 hover:scale-[1.05] cursor-pointer shadow-lg'
                                        }`}
                                    >
                                        <Sparkles size={24} />
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {status === 'analyzing' && (
                        <motion.div
                            key="analyzing"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="flex flex-col flex-1 items-center justify-center p-[64px] max-md:p-[32px] text-center"
                        >
                            <div className="relative w-24 h-24 mb-[24px] flex items-center justify-center">
                                <motion.div
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
                                    className="absolute inset-0 opacity-20 text-[#111111]"
                                >
                                    <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                                        <path d="M45.7 70.3C52.9 50.1 71.8 36.4 93.3 34.3C114.7 32.2 135.5 42 148.4 59.4C161.3 76.8 163.6 99.3 154.5 118.8C145.4 138.2 126.3 151.4 104.5 153C82.8 154.6 62.1 144.3 49.7 126.6C37.3 109 35.5 86 45.7 70.3Z" fill="currentColor" />
                                    </svg>
                                </motion.div>
                                <motion.div
                                    animate={{ rotate: -360, scale: [1, 1.1, 1] }}
                                    transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
                                    className="absolute inset-2 opacity-30 text-[#111111]"
                                >
                                    <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                                        <path d="M151.5 61.2C136.5 43.8 112 36.3 90.1 41.5C68.1 46.7 51 63.8 45 85.9C39 108 45.2 131.7 61 148.1C76.8 164.5 100.8 171 123.6 164.9C146.4 158.8 164.6 141.2 171.1 118.8C177.6 96.4 170.1 72.3 151.5 61.2Z" fill="currentColor" />
                                    </svg>
                                </motion.div>
                                <Sparkles size={32} className="text-[#111111] animate-pulse motion-reduce:animate-none relative z-10" />
                            </div>
                            <h3 className="font-display font-medium text-[24px] text-[#111111] mb-[12px]">
                                {t.analyzingTitle}
                            </h3>
                            <p className="font-sans text-[15px] text-[#666666] max-w-[360px] mx-auto leading-relaxed">
                                {t.analyzingDesc}
                            </p>
                        </motion.div>
                    )}

                    {status === 'done' && aiResponse && (
                        <motion.div
                            key="success"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="flex flex-col flex-1 p-[40px] max-md:p-[24px]"
                        >
                            <p className="font-sans text-[16px] text-[#111111] mb-[24px] leading-relaxed whitespace-pre-line">
                                {aiResponse.analise_fit}
                            </p>

                            {relatedCases.length > 0 && (
                                <div className="mb-[24px]">
                                    <h4 className="font-sans font-bold text-[14px] text-[#111111] uppercase tracking-wider mb-[12px]">
                                        {t.highlightsTitle}
                                    </h4>
                                    <ul className="list-disc pl-5 font-sans text-[15px] text-[#111111] leading-relaxed space-y-2">
                                        {relatedCases.map((item, idx) => (
                                            <li key={idx}>{item}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <div className="border-l-2 border-[#111111]/20 pl-4 py-1 mb-[40px]">
                                <p className="font-sans italic text-[15px] text-[#666666] leading-relaxed">
                                    {aiResponse.mensagem_conclusao}
                                </p>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-3 mt-auto">
                                <button
                                    type="button"
                                    onClick={handleDownloadPDF}
                                    className="flex-1 flex items-center justify-center gap-2 px-6 py-4 bg-transparent border border-[#111111]/20 text-[#111111] hover:bg-black/5 rounded-[100px] font-sans text-[14px] font-bold uppercase tracking-wider transition-colors duration-150 cursor-pointer"
                                >
                                    <Download size={18} />
                                    <span>{t.btnDownload}</span>
                                </button>
                                <a
                                    href={`https://wa.me/5511994787501?text=${encodeURIComponent(t.whatsappDoneMsg)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{ backgroundColor: theme?.text || '#111111' }}
                                    className="flex-1 flex items-center justify-center gap-2 px-6 py-4 text-white rounded-[100px] font-sans text-[14px] font-bold uppercase tracking-wider hover:scale-[1.02] transition-transform duration-150 shadow-md"
                                >
                                    <MessageCircle size={18} />
                                    <span>{t.btnWhatsApp}</span>
                                </a>
                                <button
                                    type="button"
                                    onClick={handleResetAnalysis}
                                    className="flex items-center justify-center gap-2 px-6 py-4 bg-transparent border border-[#111111]/20 text-[#111111] hover:bg-black/5 rounded-[100px] font-sans text-[14px] font-bold uppercase tracking-wider transition-colors duration-150 cursor-pointer"
                                >
                                    <RotateCcw size={16} />
                                    <span>{t.btnNewAnalysis}</span>
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {status === 'error' && (
                        <motion.div
                            key="error"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="flex flex-col flex-1 p-[40px] max-md:p-[24px] text-center items-center justify-center"
                        >
                            <h3 className="font-display font-medium text-[24px] text-[#111111] mb-[16px]">
                                {t.errorTitle}
                            </h3>
                            <p className="font-sans text-[16px] text-[#666666] mb-[32px] leading-relaxed max-w-[480px]">
                                {t.errorDesc}
                            </p>
                            <div className="flex flex-col sm:flex-row gap-3 items-center">
                                <a
                                    href={`https://wa.me/5511994787501?text=${encodeURIComponent(t.errorWhatsappMsg)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{ backgroundColor: theme?.text || '#111111' }}
                                    className="flex items-center justify-center gap-2 px-8 py-4 text-white rounded-[100px] font-sans text-[14px] font-bold uppercase tracking-wider hover:scale-[1.02] transition-transform duration-150 shadow-md"
                                >
                                    <MessageCircle size={18} />
                                    <span>{t.btnContinueWhatsApp}</span>
                                </a>
                                <button
                                    type="button"
                                    onClick={handleResetAnalysis}
                                    className="flex items-center justify-center gap-2 px-6 py-4 bg-transparent border border-[#111111]/20 text-[#111111] hover:bg-black/5 rounded-[100px] font-sans text-[14px] font-bold uppercase tracking-wider transition-colors duration-150 cursor-pointer"
                                >
                                    <RotateCcw size={16} />
                                    <span>{t.btnNewAnalysis}</span>
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* O Template Fantasma para o PDF (2 páginas A4 equilibradas, 100% i18n PT/EN/ZH, cores hex explícitas para html2canvas) */}
            {aiResponse && (
                <div className="absolute top-0 left-0 h-0 w-0 overflow-hidden pointer-events-none">
                    <div ref={pdfRef} className="w-[794px] box-border break-words" style={{ backgroundColor: '#ffffff', color: '#111827' }}>

                        {/* PÁGINA 1 — ANÁLISE SOB MEDIDA (IA) */}
                        <div className="px-12 pt-11 pb-8" style={{ backgroundColor: '#ffffff' }}>
                            <div className="pb-4 mb-5" style={{ borderBottom: '1px solid #d1d5db' }}>
                                <p className="text-[24px] font-bold uppercase tracking-tight" style={{ color: '#111827' }}>
                                    CARLOS FELIPE CARREIRA
                                </p>
                                <p className="text-[13.5px] font-medium mt-0.5" style={{ color: '#374151' }}>
                                    {t.pdf.roleTitle}
                                </p>
                                <p className="text-[11px] mt-1.5" style={{ color: '#4b5563' }}>
                                    {t.pdf.locationLine}
                                </p>
                            </div>

                            <h3 className="font-bold text-[12px] mb-2 uppercase tracking-wider" style={{ color: '#111827' }}>
                                {t.pdf.summaryHeading}
                            </h3>
                            <p className="mb-5 text-[12.5px] leading-[1.55] text-justify whitespace-pre-line" style={{ color: '#1f2937' }}>
                                {aiResponse.analise_fit}
                            </p>

                            {relatedCases.length > 0 && (
                                <div className="mb-5">
                                    <h3 className="font-bold text-[12px] mb-2 uppercase tracking-wider" style={{ color: '#111827' }}>
                                        {t.pdf.highlightsHeading}
                                    </h3>
                                    <ul className="list-disc pl-5 text-[12.5px] leading-[1.45] space-y-1.5" style={{ color: '#1f2937' }}>
                                        {relatedCases.map((item, idx) => (
                                            <li key={idx}>{item}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <div
                                className="px-4 py-3 mt-2"
                                style={{
                                    backgroundColor: '#f8fafc',
                                    borderLeft: '3px solid #111827',
                                    borderRadius: '4px',
                                    breakInside: 'avoid',
                                    pageBreakInside: 'avoid',
                                }}
                            >
                                <p className="text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: '#111827' }}>
                                    {t.pdf.conclusionHeading}
                                </p>
                                <p className="text-[12.5px] italic leading-[1.5]" style={{ color: '#374151' }}>
                                    {aiResponse.mensagem_conclusao}
                                </p>
                            </div>
                        </div>

                        {/* PÁGINA 2 — TRAJETÓRIA EXECUTIVA, FORMAÇÃO, CERTIFICAÇÕES & STACK */}
                        <div
                            className="px-12 pt-11 pb-8"
                            style={{
                                backgroundColor: '#ffffff',
                                pageBreakBefore: 'always',
                                breakBefore: 'page',
                            }}
                        >
                            <p
                                className="text-[10px] font-bold uppercase tracking-widest pb-2 mb-4"
                                style={{ color: '#6b7280', borderBottom: '1px solid #e5e7eb' }}
                            >
                                {t.pdf.page2Eyebrow}
                            </p>

                            <div className="mb-5">
                                <h3 className="font-bold text-[12px] mb-2.5 uppercase tracking-wider" style={{ color: '#111827' }}>
                                    {t.pdf.experienceHeading}
                                </h3>
                                <div className="space-y-1.5">
                                    {t.pdf.experienceItems.map((exp, idx) => (
                                        <div key={idx} className="text-[10.5px] leading-[1.35]">
                                            <div className="flex justify-between items-baseline">
                                                <p style={{ color: '#111827' }}>
                                                    <strong>{exp.company}</strong> — <span style={{ color: '#1f2937' }}>{exp.role}</span>
                                                </p>
                                                <span className="shrink-0 ml-3 font-medium" style={{ color: '#4b5563' }}>
                                                    {exp.period}
                                                </span>
                                            </div>
                                            <p style={{ color: '#4b5563' }}>{exp.highlight}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="mb-5" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                                <h3 className="font-bold text-[12px] mb-2 uppercase tracking-wider" style={{ color: '#111827' }}>
                                    {t.pdf.educationHeading}
                                </h3>
                                <ul className="list-disc pl-4 mb-2.5 text-[10.5px] leading-[1.35] space-y-1" style={{ color: '#1f2937' }}>
                                    {t.pdf.educationItems.map((edu, idx) => (
                                        <li key={idx}>
                                            <strong>{edu.degree}</strong> – {edu.institution}{' '}
                                            <span style={{ color: '#6b7280' }}>| {edu.completion}</span>
                                        </li>
                                    ))}
                                </ul>
                                <p className="text-[10.5px] leading-[1.4]" style={{ color: '#1f2937' }}>
                                    <strong>{t.pdf.certificationsLabel}</strong> {t.pdf.certificationsValue}
                                </p>
                            </div>

                            <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                                <h3 className="font-bold text-[12px] mb-2 uppercase tracking-wider" style={{ color: '#111827' }}>
                                    {t.pdf.skillsHeading}
                                </h3>
                                <div className="grid grid-cols-2 gap-x-5 gap-y-2 mb-3 text-[10.5px] leading-[1.35]" style={{ color: '#1f2937' }}>
                                    {t.pdf.skillPillars.map((pillar, idx) => (
                                        <div key={idx}>
                                            <strong>{pillar.label}</strong> {pillar.value}
                                        </div>
                                    ))}
                                </div>
                                <p className="text-[10.5px] pt-2" style={{ borderTop: '1px solid #e5e7eb', color: '#1f2937' }}>
                                    <strong>{t.pdf.languagesLabel}</strong> {t.pdf.languagesValue}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

        </section>
    );
}

interface SpeechRecognitionLike {
    lang: string;
    interimResults: boolean;
    onstart: (() => void) | null;
    onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
    onerror: ((event: { error: unknown }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
}
