import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { getSupabase } from '../../services/supabaseClient';
import { TrendingUp, Fuel, DollarSign, Sparkles, Sun, ChevronRight } from 'lucide-react';

interface CachedDailyRates {
  date: string; // Indian Standard Time date "YYYY-MM-DD"
  fuelPrices: { delhi: number; mumbai: number };
  usdInr: number;
  goldRate: number;
  lastUpdated: string;
}

const STORAGE_KEY = 'bu_daily_rates_cache_v2';

const getCurrentIstSlotKey = (): string => {
  try {
    const now = new Date();
    const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
    const istDate = ist.toISOString().slice(0, 10);
    const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    let slot = 'closing';
    if (mins < 360) slot = 'pre-market';
    else if (mins < 555) slot = 'morning';
    else if (mins < 780) slot = 'market-am';
    else if (mins < 960) slot = 'market-pm';
    else if (mins < 1260) slot = 'evening';
    return `${istDate}_${slot}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

export const LiveCivicTicker: React.FC = () => {
  const { navigateToTool } = useApp();
  const [marketStatus, setMarketStatus] = useState<'open' | 'closed'>('closed');
  const [marketCountdown, setMarketCountdown] = useState<string>('Reopens 09:15');

  // Real benchmark rates (2026 verified defaults)
  const [fuelPrices, setFuelPrices] = useState<{ delhi: number; mumbai: number }>({ delhi: 102.12, mumbai: 111.21 });
  const [usdInr, setUsdInr] = useState<number>(92.68);
  const [goldRate, setGoldRate] = useState<number>(125080);

  useEffect(() => {
    // 1. Real-time Indian Stock Market Hours (9:15 AM - 3:30 PM IST Mon-Fri)
    const checkMarket = () => {
      const now = new Date();
      const utc = now.getTime() + now.getTimezoneOffset() * 60000;
      const istDate = new Date(utc + 3600000 * 5.5);
      const day = istDate.getDay();
      const hours = istDate.getHours();
      const minutes = istDate.getMinutes();
      const timeInMins = hours * 60 + minutes;

      const isWeekday = day >= 1 && day <= 5;
      const isOpen = isWeekday && timeInMins >= 555 && timeInMins <= 930;

      if (isOpen) {
        setMarketStatus('open');
        const closeMins = 930 - timeInMins;
        const h = Math.floor(closeMins / 60);
        const m = closeMins % 60;
        setMarketCountdown(`Closes in ${h}h ${m}m`);
      } else {
        setMarketStatus('closed');
        if (isWeekday && timeInMins < 555) {
          const openMins = 555 - timeInMins;
          const h = Math.floor(openMins / 60);
          const m = openMins % 60;
          setMarketCountdown(`Opens in ${h > 0 ? `${h}h ` : ''}${m}m`);
        } else {
          setMarketCountdown('Reopens 09:15');
        }
      }
    };

    checkMarket();
    const interval = setInterval(checkMarket, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    // 2. Market-Time-Based Central Edge Function + Client Fallback
    const slotKey = getCurrentIstSlotKey();

    // Check fast local cache first (keyed by IST date + market slot)
    try {
      const cachedRaw = localStorage.getItem(STORAGE_KEY);
      if (cachedRaw) {
        const cached: CachedDailyRates = JSON.parse(cachedRaw);
        if (cached && cached.date === slotKey && cached.fuelPrices && cached.usdInr) {
          setFuelPrices(cached.fuelPrices);
          setUsdInr(cached.usdInr);
          setGoldRate(cached.goldRate);
          return;
        }
      }
    } catch {}

    const syncDailyRates = async () => {
      let currentFuel = { delhi: 102.12, mumbai: 111.21 };
      let currentUsd = 92.98;
      let currentGold = 125400;

      // Primary: Central Market-Time Supabase Edge Function (Fuel + USD/INR + Gold/Silver)
      try {
        const edgeRes = await fetch('https://nyqjcfutsqgxpnisvggv.supabase.co/functions/v1/daily-rates');
        if (edgeRes.ok) {
          const edgeJson = await edgeRes.json();
          const r = edgeJson?.rates;
          if (r?.fuel?.delhi?.petrol) {
            currentFuel = {
              delhi: r.fuel.delhi.petrol,
              mumbai: r.fuel.mumbai?.petrol || 111.21
            };
          }
          if (typeof r?.currency?.usdInr === 'number' && r.currency.usdInr >= 70 && r.currency.usdInr <= 130) {
            currentUsd = r.currency.usdInr;
          }
          if (typeof r?.bullion?.gold24k_10g === 'number' && r.bullion.gold24k_10g > 50000) {
            currentGold = r.bullion.gold24k_10g;
          }
          if (r?.fuel?.delhi?.petrol) {
            setFuelPrices(currentFuel);
            setUsdInr(currentUsd);
            setGoldRate(currentGold);
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify({
                date: slotKey,
                fuelPrices: currentFuel,
                usdInr: currentUsd,
                goldRate: currentGold,
                lastUpdated: new Date().toISOString()
              }));
            } catch {}
            return;
          }
        }
      } catch {}

      // Fallback Step A: Load static JSON baseline (/data/daily-rates.json)
      try {
        const staticRes = await fetch('/data/daily-rates.json');
        if (staticRes.ok) {
          const d = await staticRes.json();
          if (d?.fuel?.delhi?.petrol) {
            currentFuel = { delhi: d.fuel.delhi.petrol, mumbai: d.fuel.mumbai?.petrol || 111.21 };
          }
          if (typeof d?.currency?.usdInr === 'number' && d.currency.usdInr >= 70 && d.currency.usdInr <= 130) {
            currentUsd = d.currency.usdInr;
          }
          if (typeof d?.bullion?.gold24k_10g === 'number' && d.bullion.gold24k_10g > 50000) {
            currentGold = d.bullion.gold24k_10g;
          }
        }
      } catch {}

      // Step B: Direct Supabase Central Check (if updated by admin/backend)
      try {
        const supabase = getSupabase();
        if (supabase) {
          const { data: configData } = await supabase
            .from('site_config')
            .select('config_json')
            .eq('id', 'daily_rates')
            .maybeSingle();

          const r = configData?.config_json;
          if (r?.fuel?.delhi?.petrol) {
            currentFuel = {
              delhi: r.fuel.delhi.petrol,
              mumbai: r.fuel.mumbai?.petrol || currentFuel.mumbai
            };
          }
          if (typeof r?.currency?.usdInr === 'number' && r.currency.usdInr >= 70 && r.currency.usdInr <= 130) {
            currentUsd = r.currency.usdInr;
          }
          if (typeof r?.bullion?.gold24k_10g === 'number' && r.bullion.gold24k_10g > 50000) {
            currentGold = r.bullion.gold24k_10g;
          }
        }
      } catch {}

      // Step C: Live Client-Side Real-Time Fetch (runs when client opens website, CORS-enabled APIs)
      try {
        const fxRes = await fetch('https://open.er-api.com/v6/latest/USD');
        if (fxRes.ok) {
          const fxData = await fxRes.json();
          const liveInr = fxData?.rates?.INR;
          if (typeof liveInr === 'number' && liveInr >= 70 && liveInr <= 130) {
            currentUsd = parseFloat(liveInr.toFixed(2));
          }
        }
      } catch {}

      try {
        const goldRes = await fetch('https://api.gold-api.com/price/XAU');
        if (goldRes.ok) {
          const goldData = await goldRes.json();
          const xauUsd = goldData?.price;
          if (typeof xauUsd === 'number' && xauUsd > 1000 && xauUsd < 10000) {
            // Convert troy oz USD -> 10g INR with Indian import duty & GST parity (~15%)
            const estimated24k10g = Math.round(((xauUsd / 31.1034768) * currentUsd * 10 * 1.15) / 10) * 10;
            if (estimated24k10g > 50000 && estimated24k10g < 500000) {
              currentGold = estimated24k10g;
            }
          }
        }
      } catch {}

      setFuelPrices(currentFuel);
      setUsdInr(currentUsd);
      setGoldRate(currentGold);

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          date: slotKey,
          fuelPrices: currentFuel,
          usdInr: currentUsd,
          goldRate: currentGold,
          lastUpdated: new Date().toISOString()
        }));
      } catch {}
    };

    syncDailyRates();
  }, []);

  return (
    <div className="w-full bg-neutral-100/80 dark:bg-neutral-950/80 border-b border-neutral-200/60 dark:border-white/5 py-1.5 px-3 sm:px-6 text-[11px] overflow-x-auto no-scrollbar backdrop-blur-md transition-colors select-none">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 divide-x divide-neutral-200/70 dark:divide-white/10 shrink-0">
          {/* Live Indicator Pill */}
          <div className="flex items-center gap-1.5 font-black uppercase tracking-widest text-[9px] text-emerald-600 dark:text-emerald-400 shrink-0 pr-1">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span>Live Bharat Ticker</span>
          </div>

          {/* 1. Fuel Prices */}
          <button
            onClick={() => navigateToTool('fuel-cost-calculator')}
            title="Today's official fuel prices (Delhi & Mumbai)"
            className="flex items-center gap-1.5 pl-3 text-neutral-600 dark:text-neutral-300 hover:text-accent transition-colors group shrink-0 cursor-pointer"
          >
            <Fuel className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">Fuel:</span>
            <span className="font-mono text-neutral-500 dark:text-neutral-400">Delhi ₹{fuelPrices.delhi.toFixed(2)} | Mum ₹{fuelPrices.mumbai.toFixed(2)}</span>
            <ChevronRight className="w-3 h-3 text-neutral-400 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
          </button>

          {/* 2. USD/INR Currency */}
          <button
            onClick={() => navigateToTool('currency-converter')}
            title="Real-time USD to INR live forex benchmark"
            className="flex items-center gap-1.5 pl-3 text-neutral-600 dark:text-neutral-300 hover:text-emerald-500 transition-colors group shrink-0 cursor-pointer"
          >
            <DollarSign className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">USD/INR:</span>
            <span className="font-mono font-bold text-neutral-800 dark:text-neutral-200">₹{usdInr.toFixed(2)}</span>
            <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">Live</span>
            <ChevronRight className="w-3 h-3 text-neutral-400 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
          </button>

          {/* 3. NSE/BSE Market Status */}
          <button
            onClick={() => navigateToTool('sip-calculator')}
            title="NSE/BSE Indian Capital Markets Trading Session"
            className="hidden sm:flex items-center gap-1.5 pl-3 text-neutral-600 dark:text-neutral-300 hover:text-indigo-500 transition-colors group shrink-0 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">NSE/BSE:</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
              marketStatus === 'open' 
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' 
                : 'bg-neutral-200/80 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
            }`}>
              {marketStatus === 'open' ? '● Open' : '● Closed'} ({marketCountdown})
            </span>
          </button>

          {/* 4. Gold 24K Rate */}
          <button
            onClick={() => navigateToTool('gold-silver-rate-calculator')}
            title="Calculate 24K & 22K Hallmark gold with 3% GST"
            className="hidden sm:flex items-center gap-1.5 pl-3 text-neutral-600 dark:text-neutral-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors group shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">Gold 24K:</span>
            <span className="font-mono text-neutral-500 dark:text-neutral-400">₹{goldRate.toLocaleString('en-IN')}/10g</span>
            <ChevronRight className="w-3 h-3 text-neutral-400 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
          </button>

          {/* 5. Panchang & Shubh Muhurat */}
          <button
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
      </div>
    </div>
  );
};
