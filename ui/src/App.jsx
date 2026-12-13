import Admin_Dashboard from './pages/admin_Dashboard.jsx';
import User_Dashboard from './pages/user_Dashboard.jsx';
import Registration from './pages/register.jsx';
import { Routes, Route, Link } from 'react-router';
export default function App() {
  return (
    <>
      <nav>
       <ul>
        <li><Link to="/dashboard/admin">Admin-Dashboard</Link></li>
        <li><Link to="/dashboard/user">User-Dashboard</Link></li>
        <li><Link to="/registration">Registration</Link></li>
       </ul>
      </nav>
    <Routes>
      <Route path="/registration" element={<Registration />}/>
      <Route path="/dashboard/admin" element={<Admin_Dashboard />}/>
      <Route path="/dashboard/user" element={<User_Dashboard />}/>
      <Route path="*" element={<h2>404: Page Not Found</h2>} />
    </Routes>
    </>
  );
}

