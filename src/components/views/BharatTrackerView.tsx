import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import {
  ArrowLeft,
  Clock,
  RefreshCw,
  Fuel,
  DollarSign,
  Sparkles,
  TrendingUp,
  Sun,
  ChevronRight,
  ShieldCheck,
  Calculator,
  Info,
} from 'lucide-react';

const EDGE_URL = 'https://nyqjcfutsqgxpnisvggv.supabase.co/functions/v1/daily-rates';
const STORAGE_KEY = 'bu_daily_rates_cache_v3';

function getCurrentIstSlotInfo(): { slotKey: string; slotLabel: string; istDateStr: string } {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const istDate = ist.toISOString().slice(0, 10);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  let slot = 'closing';
  let slotLabel = 'Closing Session';
  if (mins < 360) {
    slot = 'pre-market';
    slotLabel = 'Pre-Market IST';
  } else if (mins < 555) {
    slot = 'morning';
    slotLabel = '6 AM Fuel Revision';
  } else if (mins < 780) {
    slot = 'market-am';
    slotLabel = 'NSE/BSE Morning';
  } else if (mins < 960) {
    slot = 'market-pm';
    slotLabel = 'NSE/BSE Afternoon';
  } else if (mins < 1260) {
    slot = 'evening';
    slotLabel = 'MCX Evening';
  }
  const istDateStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(now);
  return { slotKey: `${istDate}_${slot}`, slotLabel, istDateStr };
}

function formatIstClock(): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date());
  } catch {
    return '';
  }
}

export const BharatTrackerView: React.FC = () => {
  const { navigateToHome, navigateToTool } = useApp();

  const [istClock, setIstClock] = useState<string>(formatIstClock);
  const [{ slotLabel, istDateStr }, setSlotInfo] = useState(getCurrentIstSlotInfo);
  const [marketStatus, setMarketStatus] = useState<'open' | 'closed'>('closed');
  const [marketCountdown, setMarketCountdown] = useState<string>('Reopens 09:15 IST');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [dataSource, setDataSource] = useState<string>('Live Edge Cache');
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string>('');

  const [fuel, setFuel] = useState({
    delhi: { petrol: 102.12, diesel: 95.2, cng: 79.5 },
    mumbai: { petrol: 111.21, diesel: 97.8 },
  });
  const [forex, setForex] = useState({ usdInr: 92.98, eurInr: 101.77, aedInr: 25.32 });
  const [bullion, setBullion] = useState({ gold24k: 125400, silver1kg: 148600 });

  // Quick interactive Forex converter state
  const [fxAmount, setFxAmount] = useState<number>(100);
  const [fxCurrency, setFxCurrency] = useState<'USD' | 'EUR' | 'AED'>('USD');

  const loadRates = useCallback(async (force = false) => {
    const info = getCurrentIstSlotInfo();
    setSlotInfo(info);

    if (!force) {
      try {
        const cachedRaw = localStorage.getItem(STORAGE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (cached?.date === info.slotKey && cached.fuelPrices && cached.forex?.usdInr) {
            setFuel({
              delhi: {
                petrol: cached.fuelPrices.delhi,
                diesel: cached.fuelPrices.delhiDiesel ?? 95.2,
                cng: cached.fuelPrices.delhiCng ?? 79.5,
              },
              mumbai: {
                petrol: cached.fuelPrices.mumbai,
                diesel: cached.fuelPrices.mumbaiDiesel ?? 97.8,
              },
            });
            setForex(cached.forex);
            setBullion(cached.bullion);
            setLastUpdatedIso(cached.lastUpdated || '');
            setDataSource('Cached (Current IST Slot)');
            return;
          }
        }
      } catch {}
    }

    setIsRefreshing(true);
    try {
      const res = await fetch(EDGE_URL);
      if (res.ok) {
        const json = await res.json();
        const r = json?.rates;
        if (r?.fuel?.delhi?.petrol) {
          const nextFuel = {
            delhi: {
              petrol: r.fuel.delhi.petrol,
              diesel: r.fuel.delhi.diesel ?? 95.2,
              cng: r.fuel.delhi.cng ?? 79.5,
            },
            mumbai: {
              petrol: r.fuel.mumbai?.petrol ?? 111.21,
              diesel: r.fuel.mumbai?.diesel ?? 97.8,
            },
          };
          const nextForex = {
            usdInr: r.currency?.usdInr ?? 92.98,
            eurInr: r.currency?.eurInr ?? 101.77,
            aedInr: r.currency?.aedInr ?? 25.32,
          };
          const nextBullion = {
            gold24k: r.bullion?.gold24k_10g ?? 125400,
            silver1kg: r.bullion?.silver_1kg ?? 148600,
          };
          setFuel(nextFuel);
          setForex(nextForex);
          setBullion(nextBullion);
          setLastUpdatedIso(r.lastUpdated || new Date().toISOString());
          setDataSource(json?.source === 'refreshed' ? 'Live Refreshed Now' : 'Central Market Cache');

          try {
            localStorage.setItem(
              STORAGE_KEY,
              JSON.stringify({
                date: info.slotKey,
                fuelPrices: {
                  delhi: nextFuel.delhi.petrol,
                  delhiDiesel: nextFuel.delhi.diesel,
                  delhiCng: nextFuel.delhi.cng,
                  mumbai: nextFuel.mumbai.petrol,
                  mumbaiDiesel: nextFuel.mumbai.diesel,
                },
                forex: nextForex,
                bullion: nextBullion,
                lastUpdated: r.lastUpdated || new Date().toISOString(),
              })
            );
          } catch {}
        }
      }
    } catch {
      setDataSource('Fallback Baseline');
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRates(false);
  }, [loadRates]);

  useEffect(() => {
    const updateClockAndMarket = () => {
      setIstClock(formatIstClock());
      const now = new Date();
      const utc = now.getTime() + now.getTimezoneOffset() * 60000;
      const istDate = new Date(utc + 3600000 * 5.5);
      const day = istDate.getDay();
      const mins = istDate.getHours() * 60 + istDate.getMinutes();
      const isWeekday = day >= 1 && day <= 5;
      const isOpen = isWeekday && mins >= 555 && mins <= 930;

      if (isOpen) {
        setMarketStatus('open');
        const rem = 930 - mins;
        setMarketCountdown(`Closes in ${Math.floor(rem / 60)}h ${rem % 60}m`);
      } else {
        setMarketStatus('closed');
        if (isWeekday && mins < 555) {
          const rem = 555 - mins;
          const h = Math.floor(rem / 60);
          setMarketCountdown(`Opens in ${h > 0 ? `${h}h ` : ''}${rem % 60}m`);
        } else {
          setMarketCountdown('Reopens 09:15 IST');
        }
      }
    };

    updateClockAndMarket();
    const t = setInterval(updateClockAndMarket, 1000);
    return () => clearInterval(t);
  }, []);

  const gold22k = Math.round((bullion.gold24k * 0.916) / 10) * 10;
  const gold18k = Math.round((bullion.gold24k * 0.75) / 10) * 10;
  const activeFxRate =
    fxCurrency === 'USD' ? forex.usdInr : fxCurrency === 'EUR' ? forex.eurInr : forex.aedInr;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Top Breadcrumb & Header */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={navigateToHome}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-accent transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to BharatUtility
        </button>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-br from-indigo-600/10 via-emerald-500/5 to-transparent border border-neutral-200/80 dark:border-white/10">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold uppercase tracking-wider">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              Live Bharat Tracker · {slotLabel}
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold font-display tracking-tight text-neutral-900 dark:text-white">
              Bharat Daily Market & Civic Pulse
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-2xl">
              Live Indian fuel revisions, forex exchange benchmarks, 24K/22K gold & silver bullion rates, NSE/BSE market session status, and Vedic Panchang — synced automatically by IST market hours.
            </p>
          </div>

          <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
            <div className="flex items-center gap-2 text-lg font-mono font-bold text-neutral-900 dark:text-white">
              <Clock className="w-4 h-4 text-indigo-500" />
              {istClock} IST
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">{istDateStr}</div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-medium">
                {dataSource}
              </span>
              <button
                type="button"
                onClick={() => loadRates(true)}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-white text-xs font-bold hover:bg-accent/90 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Fuel + Forex */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Fuel Card */}
        <section className="p-6 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-white/10 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
                <Fuel className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-neutral-900 dark:text-white">Fuel Prices (India)</h2>
                <p className="text-xs text-neutral-500">Updated daily at 6:00 AM IST</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigateToTool('fuel-cost-calculator')}
              className="text-xs font-bold text-rose-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Trip Cost Calc <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/60 dark:border-white/5 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-neutral-500">New Delhi (NCR)</div>
              <div className="flex justify-between text-sm">
                <span className="text-neutral-600 dark:text-neutral-400">Petrol</span>
                <span className="font-mono font-bold text-neutral-900 dark:text-white">₹{fuel.delhi.petrol.toFixed(2)} / L</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-neutral-600 dark:text-neutral-400">Diesel</span>
                <span className="font-mono font-bold text-neutral-900 dark:text-white">₹{fuel.delhi.diesel.toFixed(2)} / L</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-neutral-600 dark:text-neutral-400">CNG</span>
                <span className="font-mono font-bold text-neutral-900 dark:text-white">₹{fuel.delhi.cng.toFixed(2)} / kg</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/60 dark:border-white/5 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-neutral-500">Mumbai (MH)</div>
              <div className="flex justify-between text-sm">
                <span className="text-neutral-600 dark:text-neutral-400">Petrol</span>
                <span className="font-mono font-bold text-neutral-900 dark:text-white">₹{fuel.mumbai.petrol.toFixed(2)} / L</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-neutral-600 dark:text-neutral-400">Diesel</span>
                <span className="font-mono font-bold text-neutral-900 dark:text-white">₹{fuel.mumbai.diesel.toFixed(2)} / L</span>
              </div>
              <button
                type="button"
                onClick={() => navigateToTool('india-fuel-prices')}
                className="w-full mt-1 text-left text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                View 16+ Metro Cities →
              </button>
            </div>
          </div>
        </section>

        {/* 2. Forex Card + Quick Converter */}
        <section className="p-6 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-white/10 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-neutral-900 dark:text-white">Live Forex → INR</h2>
                <p className="text-xs text-neutral-500">Real-time mid-market benchmarks</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigateToTool('currency-converter')}
              className="text-xs font-bold text-emerald-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Full Converter <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { code: 'USD', label: 'US Dollar', rate: forex.usdInr },
              { code: 'EUR', label: 'Euro', rate: forex.eurInr },
              { code: 'AED', label: 'UAE Dirham', rate: forex.aedInr },
            ].map((item) => (
              <div
                key={item.code}
                className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/60 dark:border-white/5"
              >
                <div className="text-[11px] font-bold text-neutral-500">{item.code} / INR</div>
                <div className="text-lg font-mono font-extrabold text-neutral-900 dark:text-white mt-0.5">
                  ₹{item.rate.toFixed(2)}
                </div>
                <div className="text-[10px] text-neutral-400">{item.label}</div>
              </div>
            ))}
          </div>

          {/* Mini Instant Converter */}
          <div className="p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                value={fxAmount}
                onChange={(e) => setFxAmount(Math.max(0, Number(e.target.value) || 0))}
                className="w-24 px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-white/10 text-sm font-mono font-bold text-neutral-900 dark:text-white"
              />
              <select
                value={fxCurrency}
                onChange={(e) => setFxCurrency(e.target.value as 'USD' | 'EUR' | 'AED')}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-white/10 text-sm font-bold text-neutral-900 dark:text-white"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="AED">AED</option>
              </select>
            </div>
            <div className="text-sm font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
              = ₹{(fxAmount * activeFxRate).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </div>
          </div>
        </section>
      </div>

      {/* Section 3: Gold & Silver Bullion */}
      <section className="p-6 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-white/10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-neutral-900 dark:text-white">Gold & Silver Bullion Rates (India)</h2>
              <p className="text-xs text-neutral-500">24K, 22K Hallmark, 18K & 999 Silver benchmarks</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigateToTool('gold-silver-rate-calculator')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold hover:bg-amber-500/20 transition-colors cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5" /> Open Jewellery & GST Calculator
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20">
            <div className="text-xs font-bold text-amber-600 dark:text-amber-400">24K Gold (999)</div>
            <div className="text-xl font-mono font-extrabold text-neutral-900 dark:text-white mt-1">
              ₹{bullion.gold24k.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              per 10g · ₹{Math.round(bullion.gold24k / 10).toLocaleString('en-IN')}/g
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/60 dark:border-white/5">
            <div className="text-xs font-bold text-neutral-600 dark:text-neutral-300">22K Gold (916)</div>
            <div className="text-xl font-mono font-extrabold text-neutral-900 dark:text-white mt-1">
              ₹{gold22k.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              per 10g · ₹{Math.round(gold22k / 10).toLocaleString('en-IN')}/g
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/60 dark:border-white/5">
            <div className="text-xs font-bold text-neutral-600 dark:text-neutral-300">18K Gold (750)</div>
            <div className="text-xl font-mono font-extrabold text-neutral-900 dark:text-white mt-1">
              ₹{gold18k.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              per 10g · ₹{Math.round(gold18k / 10).toLocaleString('en-IN')}/g
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/60 dark:border-white/5">
            <div className="text-xs font-bold text-neutral-600 dark:text-neutral-300">Silver (999)</div>
            <div className="text-xl font-mono font-extrabold text-neutral-900 dark:text-white mt-1">
              ₹{bullion.silver1kg.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              per 1kg · ₹{Math.round(bullion.silver1kg / 100).toLocaleString('en-IN')}/10g
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: NSE/BSE Market Hours + Panchang */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-6 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-neutral-900 dark:text-white">NSE / BSE Market Session</h2>
                <p className="text-xs text-neutral-500">{marketCountdown}</p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                marketStatus === 'open'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {marketStatus === 'open' ? '● Market Open' : '● Market Closed'}
            </span>
          </div>

          <div className="text-xs space-y-2 text-neutral-600 dark:text-neutral-400 bg-neutral-50 dark:bg-neutral-800/40 p-4 rounded-2xl">
            <div className="flex justify-between"><span>Pre-Open Session</span><span className="font-mono font-semibold">09:00 – 09:08 IST</span></div>
            <div className="flex justify-between"><span>Normal Equity Trading (Mon–Fri)</span><span className="font-mono font-semibold">09:15 – 15:30 IST</span></div>
            <div className="flex justify-between"><span>MCX Bullion & Commodity</span><span className="font-mono font-semibold">09:00 – 23:30 IST</span></div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => navigateToTool('sip-calculator')} className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 cursor-pointer">
              SIP Calculator →
            </button>
            <button type="button" onClick={() => navigateToTool('stock-average-calculator')} className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 cursor-pointer">
              Stock Average →
            </button>
          </div>
        </section>

        <section className="p-6 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                <Sun className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-neutral-900 dark:text-white">Vedic Panchang & Muhurat</h2>
                <p className="text-xs text-neutral-500">Live Choghadiya, Rahu Kaal & Shubh Muhurat</p>
              </div>
            </div>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Check today's exact Shubh, Labh, Amrit, and Rahu Kaal timings calculated dynamically for your city and IST timezone before starting new purchases, travel, or investments.
          </p>
          <button
            type="button"
            onClick={() => navigateToTool('panchang-choghadiya-muhurat-clock')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors cursor-pointer"
          >
            Open Live Panchang Clock <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </section>
      </div>

      {/* Transparency / Architecture Note */}
      <div className="p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-white/10 flex items-start gap-3 text-xs text-neutral-600 dark:text-neutral-400">
        <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
            How Bharat Tracker Stays Fast & Accurate
            {lastUpdatedIso && (
              <span className="font-normal text-[11px] text-neutral-400 inline-flex items-center gap-1">
                <Info className="w-3 h-3" /> Last synced {new Date(lastUpdatedIso).toLocaleString('en-IN')}
              </span>
            )}
          </div>
          <p>
            Rates refresh automatically on IST market slots (6 AM fuel revision, NSE/BSE morning & afternoon, MCX evening) and overwrite a single central cache record so the platform stays instant with zero bloat.
          </p>
        </div>
      </div>
    </div>
  );
};
