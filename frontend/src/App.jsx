import { Navigate, Route, Routes } from 'react-router-dom';

import Help from './pages/Help';
import Home from './pages/Home';
import Hub from './pages/Hub';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/hub" replace />} />
      <Route path="/home" element={<Home />} />
      <Route path="/hub" element={<Hub />} />
      <Route path="/help" element={<Help />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
