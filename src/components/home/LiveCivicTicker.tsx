import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { getSupabase } from '../../services/supabaseClient';
import {
  TrendingUp,
  Fuel,
  DollarSign,
  Sparkles,
  Sun,
  ChevronRight,
  ArrowUpRight,
} from 'lucide-react';

interface CachedDailyRates {
  date: string;
  fuelPrices: {
    delhi: number;
    delhiDiesel: number;
    delhiCng: number;
    mumbai: number;
    mumbaiDiesel: number;
  };
  forex: { usdInr: number; eurInr: number; aedInr: number };
  bullion: { gold24k: number; silver1kg: number };
  lastUpdated: string;
}

const STORAGE_KEY = 'bu_daily_rates_cache_v3';
const EDGE_URL = 'https://nyqjcfutsqgxpnisvggv.supabase.co/functions/v1/daily-rates';

const getCurrentIstSlotKey = (): string => {
  try {
    const now = new Date();
    const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
    const istDate = ist.toISOString().slice(0, 10);
    const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    if (mins < 360) return `${istDate}_pre-market`;
    if (mins < 555) return `${istDate}_morning`;
    if (mins < 780) return `${istDate}_market-am`;
    if (mins < 960) return `${istDate}_market-pm`;
    if (mins < 1260) return `${istDate}_evening`;
    return `${istDate}_closing`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

export const LiveCivicTicker: React.FC = () => {
  const { navigateToTool, navigateToBharatTracker } = useApp();
  const [marketStatus, setMarketStatus] = useState<'open' | 'closed'>('closed');
  const [marketCountdown, setMarketCountdown] = useState<string>('Reopens 09:15');

  const [fuelPrices, setFuelPrices] = useState({
    delhi: 102.12,
    delhiDiesel: 95.2,
    delhiCng: 79.5,
    mumbai: 111.21,
    mumbaiDiesel: 97.8,
  });
  const [forex, setForex] = useState({ usdInr: 92.98, eurInr: 101.77, aedInr: 25.32 });
  const [bullion, setBullion] = useState({ gold24k: 125400, silver1kg: 148600 });

  useEffect(() => {
    const checkMarket = () => {
      const now = new Date();
      const utc = now.getTime() + now.getTimezoneOffset() * 60000;
      const istDate = new Date(utc + 3600000 * 5.5);
      const day = istDate.getDay();
      const timeInMins = istDate.getHours() * 60 + istDate.getMinutes();

      const isWeekday = day >= 1 && day <= 5;
      const isOpen = isWeekday && timeInMins >= 555 && timeInMins <= 930;

      if (isOpen) {
        setMarketStatus('open');
        const closeMins = 930 - timeInMins;
        setMarketCountdown(`Closes in ${Math.floor(closeMins / 60)}h ${closeMins % 60}m`);
      } else {
        setMarketStatus('closed');
        if (isWeekday && timeInMins < 555) {
          const openMins = 555 - timeInMins;
          const h = Math.floor(openMins / 60);
          setMarketCountdown(`Opens in ${h > 0 ? `${h}h ` : ''}${openMins % 60}m`);
        } else {
          setMarketCountdown('Reopens 09:15');
        }
      }
    };

    checkMarket();
    const interval = setInterval(checkMarket, 60000);
    return () => clearInterval(interval);
  }, []);

  const syncDailyRates = useCallback(async () => {
    const slotKey = getCurrentIstSlotKey();

    try {
      const cachedRaw = localStorage.getItem(STORAGE_KEY);
      if (cachedRaw) {
        const cached: CachedDailyRates = JSON.parse(cachedRaw);
        if (cached && cached.date === slotKey && cached.fuelPrices && cached.forex?.usdInr) {
          setFuelPrices(cached.fuelPrices);
          setForex(cached.forex);
          setBullion(cached.bullion);
          return;
        }
      }
    } catch {}

    let nextFuel = { ...fuelPrices };
    let nextForex = { ...forex };
    let nextBullion = { ...bullion };
    let updatedAt = new Date().toISOString();
    let gotEdge = false;

    try {
      const edgeRes = await fetch(EDGE_URL);
      if (edgeRes.ok) {
        const edgeJson = await edgeRes.json();
        const r = edgeJson?.rates;
        if (r?.fuel?.delhi?.petrol) {
          nextFuel = {
            delhi: r.fuel.delhi.petrol,
            delhiDiesel: r.fuel.delhi.diesel ?? 95.2,
            delhiCng: r.fuel.delhi.cng ?? 79.5,
            mumbai: r.fuel.mumbai?.petrol ?? 111.21,
            mumbaiDiesel: r.fuel.mumbai?.diesel ?? 97.8,
          };
          if (typeof r?.currency?.usdInr === 'number') {
            nextForex = {
              usdInr: r.currency.usdInr,
              eurInr: r.currency.eurInr ?? nextForex.eurInr,
              aedInr: r.currency.aedInr ?? nextForex.aedInr,
            };
          }
          if (typeof r?.bullion?.gold24k_10g === 'number') {
            nextBullion = {
              gold24k: r.bullion.gold24k_10g,
              silver1kg: r.bullion.silver_1kg ?? nextBullion.silver1kg,
            };
          }
          updatedAt = r.lastUpdated || updatedAt;
          gotEdge = true;
        }
      }
    } catch {}

    if (!gotEdge) {
      try {
        const staticRes = await fetch('/data/daily-rates.json');
        if (staticRes.ok) {
          const d = await staticRes.json();
          if (d?.fuel?.delhi?.petrol) {
            nextFuel = {
              delhi: d.fuel.delhi.petrol,
              delhiDiesel: d.fuel.delhi.diesel ?? 95.2,
              delhiCng: d.fuel.delhi.cng ?? 79.5,
              mumbai: d.fuel.mumbai?.petrol ?? 111.21,
              mumbaiDiesel: d.fuel.mumbai?.diesel ?? 97.8,
            };
          }
          if (typeof d?.currency?.usdInr === 'number') nextForex.usdInr = d.currency.usdInr;
          if (typeof d?.bullion?.gold24k_10g === 'number') nextBullion.gold24k = d.bullion.gold24k_10g;
        }
      } catch {}

      try {
        const supabase = getSupabase();
        if (supabase) {
          const { data: configData } = await supabase
            .from('site_config')
            .select('config_json')
            .eq('id', 'daily_rates')
            .maybeSingle();
          const r = configData?.config_json;
          if (r?.currency?.usdInr) nextForex.usdInr = r.currency.usdInr;
          if (r?.bullion?.gold24k_10g) nextBullion.gold24k = r.bullion.gold24k_10g;
        }
      } catch {}

      try {
        const [fxRes, xauRes] = await Promise.all([
          fetch('https://open.er-api.com/v6/latest/USD'),
          fetch('https://api.gold-api.com/price/XAU'),
        ]);
        if (fxRes.ok) {
          const fx = await fxRes.json();
          const inr = fx?.rates?.INR;
          if (typeof inr === 'number' && inr >= 70 && inr <= 130) {
            nextForex.usdInr = parseFloat(inr.toFixed(2));
            if (fx.rates.EUR) nextForex.eurInr = parseFloat((inr / fx.rates.EUR).toFixed(2));
            if (fx.rates.AED) nextForex.aedInr = parseFloat((inr / fx.rates.AED).toFixed(2));
          }
        }
        if (xauRes.ok) {
          const g = await xauRes.json();
          if (typeof g?.price === 'number' && g.price > 1000) {
            nextBullion.gold24k = Math.round(((g.price / 31.1034768) * nextForex.usdInr * 10 * 1.15) / 10) * 10;
          }
        }
      } catch {}
    }

    setFuelPrices(nextFuel);
    setForex(nextForex);
    setBullion(nextBullion);

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          date: slotKey,
          fuelPrices: nextFuel,
          forex: nextForex,
          bullion: nextBullion,
          lastUpdated: updatedAt,
        })
      );
    } catch {}
  }, []);

  useEffect(() => {
    syncDailyRates();
  }, [syncDailyRates]);

  return (
    <div className="w-full bg-neutral-100/80 dark:bg-neutral-950/80 border-b border-neutral-200/60 dark:border-white/5 py-1.5 px-3 sm:px-6 text-[11px] overflow-x-auto no-scrollbar backdrop-blur-md transition-colors select-none">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 divide-x divide-neutral-200/70 dark:divide-white/10 shrink-0">
          {/* Live Indicator Pill -> Opens Dedicated Bharat Tracker Page */}
          <button
            type="button"
            onClick={navigateToBharatTracker}
            title="Open Full Live Bharat Tracker"
            className="flex items-center gap-1.5 font-black uppercase tracking-widest text-[9px] text-emerald-600 dark:text-emerald-400 shrink-0 pr-1 hover:opacity-80 cursor-pointer"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span>Live Bharat Ticker</span>
          </button>

          {/* 1. Fuel Prices */}
          <button
            type="button"
            onClick={() => navigateToTool('fuel-cost-calculator')}
            title="Today's official fuel prices (Delhi & Mumbai)"
            className="flex items-center gap-1.5 pl-3 text-neutral-600 dark:text-neutral-300 hover:text-accent transition-colors group shrink-0 cursor-pointer"
          >
            <Fuel className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">Fuel:</span>
            <span className="font-mono text-neutral-500 dark:text-neutral-400">
              Delhi ₹{fuelPrices.delhi.toFixed(2)} | Mum ₹{fuelPrices.mumbai.toFixed(2)}
            </span>
            <ChevronRight className="w-3 h-3 text-neutral-400 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
          </button>

          {/* 2. USD/INR Currency */}
          <button
            type="button"
            onClick={() => navigateToTool('currency-converter')}
            title="Real-time USD to INR live forex benchmark"
            className="flex items-center gap-1.5 pl-3 text-neutral-600 dark:text-neutral-300 hover:text-emerald-500 transition-colors group shrink-0 cursor-pointer"
          >
            <DollarSign className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">USD/INR:</span>
            <span className="font-mono font-bold text-neutral-800 dark:text-neutral-200">₹{forex.usdInr.toFixed(2)}</span>
            <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">Live</span>
            <ChevronRight className="w-3 h-3 text-neutral-400 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
          </button>

          {/* 3. NSE/BSE Market Status */}
          <button
            type="button"
            onClick={() => navigateToTool('sip-calculator')}
            title="NSE/BSE Indian Capital Markets Trading Session"
            className="hidden sm:flex items-center gap-1.5 pl-3 text-neutral-600 dark:text-neutral-300 hover:text-indigo-500 transition-colors group shrink-0 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">NSE/BSE:</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                marketStatus === 'open'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-neutral-200/80 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {marketStatus === 'open' ? '● Open' : '● Closed'} ({marketCountdown})
            </span>
          </button>

          {/* 4. Gold 24K Rate */}
          <button
            type="button"
            onClick={() => navigateToTool('gold-silver-rate-calculator')}
            title="Calculate 24K & 22K Hallmark gold with 3% GST"
            className="hidden sm:flex items-center gap-1.5 pl-3 text-neutral-600 dark:text-neutral-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors group shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">Gold 24K:</span>
            <span className="font-mono text-neutral-500 dark:text-neutral-400">
              ₹{bullion.gold24k.toLocaleString('en-IN')}/10g
            </span>
            <ChevronRight className="w-3 h-3 text-neutral-400 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
          </button>

          {/* 5. Panchang & Shubh Muhurat */}
          <button
            type="button"
            onClick={() => navigateToTool('panchang-choghadiya-muhurat-clock')}
            title="Today's live Choghadiya, Tithi & Shubh Muhurat"
            className="hidden md:flex items-center gap-1.5 pl-3 text-neutral-600 dark:text-neutral-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors group shrink-0 cursor-pointer"
          >
            <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">Panchang:</span>
            <span className="text-neutral-500 dark:text-neutral-400">Live Shubh Muhurat</span>
            <ChevronRight className="w-3 h-3 text-neutral-400 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
          </button>
        </div>

        {/* Dedicated Bharat Tracker Page CTA */}
        <button
          type="button"
          onClick={navigateToBharatTracker}
          className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition-colors shrink-0 cursor-pointer"
        >
          <span>Full Tracker</span>
          <ArrowUpRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
