import { BrowserRouter, Route, Routes } from 'react-router-dom';
import HomePage from './pages/HomePage';
import DaftarBalitaPage from './pages/DaftarBalitaPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/kader/balita/baru" element={<DaftarBalitaPage />} />
        <Route path="*" element={<HomePage />} />
      </Routes>
    </BrowserRouter>
  );
}