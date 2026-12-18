import { useState } from 'react';
import { automationRules as initial } from '../data/mockData';
import TopBar from '../components/TopBar';
import { Zap, Plus, Trash2, ToggleLeft, ToggleRight } from 'lucide-react';

const TYPE_LABELS = {
  undercut: 'Undercut by %',
  margin_guard: 'Minimum Margin',
  range: 'Price Range Lock',
  match: 'Match Competitor',
};

const TYPE_COLORS = {
  undercut: 'bg-indigo-100 text-indigo-700',
  margin_guard: 'bg-emerald-100 text-emerald-700',
  range: 'bg-amber-100 text-amber-700',
  match: 'bg-blue-100 text-blue-700',
};

function RuleCard({ rule, onToggle, onDelete }) {
  return (
    <div className={`bg-white border rounded-xl p-5 space-y-3 transition-opacity ${!rule.enabled ? 'opacity-60' : ''}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${TYPE_COLORS[rule.type]}`}>
            {TYPE_LABELS[rule.type]}
          </span>
          {rule.enabled ? (
            <span className="text-xs text-emerald-600 font-medium">Active</span>
          ) : (
            <span className="text-xs text-slate-400">Paused</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => onToggle(rule.id)} className="text-slate-400 hover:text-indigo-600">
            {rule.enabled ? <ToggleRight size={22} className="text-indigo-600" /> : <ToggleLeft size={22} />}
          </button>
          <button onClick={() => onDelete(rule.id)} className="text-slate-400 hover:text-red-500">
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div>
        <h3 className="font-semibold text-slate-800">{rule.name}</h3>
        <p className="text-sm text-slate-500 mt-0.5">{rule.description}</p>
      </div>
      <div className="flex gap-4 text-sm text-slate-600">
        {rule.margin !== null && (
          <span>Margin: <strong>{rule.margin}%</strong></span>
        )}
        {rule.minPrice !== null && (
          <span>Min: <strong>${rule.minPrice}</strong></span>
        )}
        {rule.maxPrice !== null && (
          <span>Max: <strong>${rule.maxPrice}</strong></span>
        )}
        <span className="ml-auto text-slate-400 text-xs">{rule.appliedTo} products</span>
      </div>
    </div>
  );
}

function AddRuleModal({ onClose, onAdd }) {
  const [form, setForm] = useState({
    name: '',
    description: '',
    type: 'undercut',
    margin: '',
    minPrice: '',
    maxPrice: '',
  });

  function handleSubmit(e) {
    e.preventDefault();
    onAdd({
      id: Date.now(),
      ...form,
      margin: form.margin ? parseFloat(form.margin) : null,
      minPrice: form.minPrice ? parseFloat(form.minPrice) : null,
      maxPrice: form.maxPrice ? parseFloat(form.maxPrice) : null,
      enabled: true,
      appliedTo: 0,
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
        <h2 className="text-lg font-semibold text-slate-800 mb-4">New Automation Rule</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-600">Rule Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              placeholder="e.g. Beat Shopee Prices"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              placeholder="Short description"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600">Rule Type</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            >
              {Object.entries(TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          {(form.type === 'undercut' || form.type === 'margin_guard') && (
            <div>
              <label className="text-sm font-medium text-slate-600">Margin (%)</label>
              <input
                type="number" step="0.1" min="0"
                value={form.margin}
                onChange={(e) => setForm({ ...form, margin: e.target.value })}
                className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                placeholder="e.g. 2"
              />
            </div>
          )}
          {form.type === 'range' && (
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-600">Min Price ($)</label>
                <input type="number" step="0.01" value={form.minPrice} onChange={(e) => setForm({ ...form, minPrice: e.target.value })} className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" placeholder="0" />
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium text-slate-600">Max Price ($)</label>
                <input type="number" step="0.01" value={form.maxPrice} onChange={(e) => setForm({ ...form, maxPrice: e.target.value })} className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" placeholder="9999" />
              </div>
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700">
              Create Rule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Automation() {
  const [rules, setRules] = useState(initial);
  const [showModal, setShowModal] = useState(false);

  function handleToggle(id) {
    setRules((prev) => prev.map((r) => r.id === id ? { ...r, enabled: !r.enabled } : r));
  }
  function handleDelete(id) {
    setRules((prev) => prev.filter((r) => r.id !== id));
  }
  function handleAdd(rule) {
    setRules((prev) => [...prev, rule]);
  }

  const activeCount = rules.filter((r) => r.enabled).length;

  return (
    <div>
      <TopBar title="Automation Rules" subtitle="Configure auto-repricing logic" />
      <div className="p-6 space-y-5">
        {/* Header strip */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center">
              <Zap size={18} className="text-indigo-600" />
            </div>
            <div>
              <div className="font-semibold text-slate-800">{activeCount} rules active</div>
              <div className="text-xs text-slate-400">{rules.length - activeCount} paused</div>
            </div>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
          >
            <Plus size={15} /> New Rule
          </button>
        </div>

        {/* Rules grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rules.map((r) => (
            <RuleCard key={r.id} rule={r} onToggle={handleToggle} onDelete={handleDelete} />
          ))}
        </div>

        {rules.length === 0 && (
          <div className="text-center py-16 text-slate-400">
            <Zap size={40} className="mx-auto mb-3 opacity-30" />
            <p>No automation rules yet. Create one to get started.</p>
          </div>
        )}
      </div>

      {showModal && <AddRuleModal onClose={() => setShowModal(false)} onAdd={handleAdd} />}
    </div>
  );
}
