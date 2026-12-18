import { useState } from 'react';
import TopBar from '../components/TopBar';
import { Save } from 'lucide-react';

function Section({ title, children }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="font-semibold text-slate-800 mb-4">{title}</h3>
      {children}
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-slate-600">{label}</label>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
      {children}
    </div>
  );
}

export default function Settings() {
  const [saved, setSaved] = useState(false);

  function handleSave() {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div>
      <TopBar title="Settings" subtitle="Configure your pricing automation app" />
      <div className="p-6 space-y-5 max-w-2xl">
        <Section title="Account">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Store Name">
              <input defaultValue="My Online Shop" className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
            </Field>
            <Field label="Currency">
              <select className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                <option>USD ($)</option>
                <option>IDR (Rp)</option>
                <option>EUR (€)</option>
                <option>SGD (S$)</option>
              </select>
            </Field>
            <Field label="Email">
              <input type="email" defaultValue="admin@pricebot.io" className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
            </Field>
            <Field label="Timezone">
              <select className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                <option>Asia/Jakarta (UTC+7)</option>
                <option>Asia/Singapore (UTC+8)</option>
                <option>UTC</option>
              </select>
            </Field>
          </div>
        </Section>

        <Section title="Pricing Rules Defaults">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Minimum Profit Margin (%)" hint="Never reprice below this margin">
              <input type="number" defaultValue={15} className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
            </Field>
            <Field label="Max Price Drop Per Day (%)" hint="Safety cap on automated price drops">
              <input type="number" defaultValue={10} className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
            </Field>
            <Field label="Rounding Rule">
              <select className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                <option>Round to nearest .99</option>
                <option>Round to nearest .00</option>
                <option>Round to nearest .49</option>
                <option>No rounding</option>
              </select>
            </Field>
            <Field label="Competing Shops">
              <select multiple className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 h-24">
                <option selected>Tokopedia</option>
                <option selected>Shopee</option>
                <option selected>Lazada</option>
                <option>Bukalapak</option>
                <option>Blibli</option>
              </select>
            </Field>
          </div>
        </Section>

        <Section title="Integrations">
          <div className="space-y-3">
            {[
              { name: 'Tokopedia API', connected: true },
              { name: 'Shopee Open Platform', connected: true },
              { name: 'Lazada Seller API', connected: false },
              { name: 'Telegram Bot', connected: false },
            ].map((i) => (
              <div key={i.name} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                <span className="text-sm text-slate-700">{i.name}</span>
                {i.connected ? (
                  <span className="text-xs text-emerald-600 font-medium bg-emerald-50 px-2 py-0.5 rounded-full">Connected</span>
                ) : (
                  <button className="text-xs text-indigo-600 hover:underline">Connect</button>
                )}
              </div>
            ))}
          </div>
        </Section>

        <Section title="Danger Zone">
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-red-50 border border-red-200 rounded-lg">
              <div>
                <div className="text-sm font-medium text-red-700">Reset all automation rules</div>
                <div className="text-xs text-red-500">This will delete all configured rules.</div>
              </div>
              <button className="text-xs px-3 py-1.5 bg-red-600 text-white rounded-lg hover:bg-red-700">
                Reset
              </button>
            </div>
            <div className="flex items-center justify-between p-3 bg-red-50 border border-red-200 rounded-lg">
              <div>
                <div className="text-sm font-medium text-red-700">Clear price history</div>
                <div className="text-xs text-red-500">Permanently removes all historical price data.</div>
              </div>
              <button className="text-xs px-3 py-1.5 bg-red-600 text-white rounded-lg hover:bg-red-700">
                Clear
              </button>
            </div>
          </div>
        </Section>

        <button
          onClick={handleSave}
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 transition-colors"
        >
          <Save size={15} />
          {saved ? 'Saved!' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}
