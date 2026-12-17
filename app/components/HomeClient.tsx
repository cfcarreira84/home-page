'use client';

import { useState } from 'react';
import Navbar from './Navbar';
import HeroSlider from './HeroSlider';
import FilterGrid, { categoryTheme } from './FilterGrid';
import AboutSection from './AboutSection';
import AgentTerminal from './AgentTerminal';
import Footer from './Footer';

export default function HomeClient() {
  const [activeFilter, setActiveFilter] = useState('ALL');
  const theme = categoryTheme[activeFilter];

  return (
    <main className="min-h-screen relative bg-cosmos-base overflow-x-hidden">
      <Navbar />

      <div className="flex flex-col relative z-0">
        <HeroSlider />

        {/* Fundo Global Controlado pelo Filtro (Camada única sincronizada) */}
        <div
          className="flex flex-col w-full transition-colors duration-500 ease-in-out"
          style={{ backgroundColor: theme.bg }}
        >
          <FilterGrid
            activeFilter={activeFilter}
            setActiveFilter={setActiveFilter}
            theme={theme}
          />
          <AboutSection theme={theme} />
          <AgentTerminal theme={theme} />
          <Footer theme={theme} />
        </div>
      </div>
    </main>
  );
}
