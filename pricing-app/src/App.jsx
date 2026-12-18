import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import ScrapeBanner from './components/ScrapeBanner';
import DataProvider from './lib/DataProvider';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Automation from './pages/Automation';
import Scraping from './pages/Scraping';
import Alerts from './pages/Alerts';
import Analytics from './pages/Analytics';
import Settings from './pages/Settings';
import Capture from './pages/Capture';

export default function App() {
  return (
    <BrowserRouter>
      <DataProvider>
        <div className="flex min-h-screen bg-slate-50">
          <Sidebar />
          <main className="flex-1 ml-60 min-h-screen overflow-auto">
            <ScrapeBanner />
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/products" element={<Products />} />
              <Route path="/automation" element={<Automation />} />
              <Route path="/capture" element={<Capture />} />
              <Route path="/scraping" element={<Scraping />} />
              <Route path="/alerts" element={<Alerts />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </main>
        </div>
      </DataProvider>
    </BrowserRouter>
  );
}
