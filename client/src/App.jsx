import { lazy } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/fraunces/opsz.css';         // headings (website.zip)
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/work-sans';                // body text (website.zip)
import './tokens.css';  // website.zip design tokens (loaded first)
import './styles.css';
import './theme.css';   // the prototype's look (index.html), applied on top
import './ui.css';      // website.zip look (Phase 1), loaded last so it wins
import { AppProvider } from './state.jsx';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import FeedbackPage from './pages/Feedback.jsx';   // also holds the home page's reviews section, so it loads with it

// Every other page is downloaded only when someone opens it, so the home page needs less code on a phone
// (Layout.jsx shows a short "Loading…" while a page's code arrives).
const named = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const authPage = (name) => named(() => import('./pages/Auth.jsx'), name);
const infoPage = (name) => named(() => import('./pages/Info.jsx'), name);
const Product = lazy(() => import('./pages/Product.jsx'));
const Wishlist = lazy(() => import('./pages/Wishlist.jsx'));
const Admin = lazy(() => import('./admin/Admin.jsx'));
const Corporate = lazy(() => import('./pages/Corporate.jsx'));
const CustomOrders = lazy(() => import('./pages/CustomOrders.jsx'));
const Collection = lazy(() => import('./pages/Collection.jsx'));
const [Account, Forgot, Login, Register, Reset, Verify, VerifyEmail] = ['Account', 'Forgot', 'Login', 'Register', 'Reset', 'Verify', 'VerifyEmail'].map(authPage);
const [About, Contact, HowOrdering, Privacy, Terms] = ['About', 'Contact', 'HowOrdering', 'Privacy', 'Terms'].map(infoPage);

function NotFound() {
  return (
    <div className="wrap page-head">
      <h1 style={{ fontSize: 'var(--size-section)' }}>Page not found</h1>
      <p>The address may be mistyped, or the page has moved.</p>
      <div><Link className="btn quiet" to="/">Go to the collection</Link></div>
    </div>
  );
}

// Routes shared by the real site (BrowserRouter, main.jsx) and the preview build (MemoryRouter, demo/main-demo.jsx).
export default function App({ children }) {
  return (
    // reducedMotion="user" for Motion's own shorthands; transform strings are handled in motion.js
    <MotionConfig reducedMotion="user">
      <AppProvider>
        {children}
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="collection" element={<Collection />} />
            <Route path="product/:slug" element={<Product />} />
            <Route path="enquiry-list" element={<Wishlist />} />
            <Route path="wishlist" element={<Navigate to="/enquiry-list" replace />} />
            <Route path="about" element={<About />} />
            <Route path="corporate-orders" element={<Corporate />} />
            <Route path="custom-orders" element={<CustomOrders />} />
            <Route path="how-ordering-works" element={<HowOrdering />} />
            <Route path="contact" element={<Contact />} />
            <Route path="feedback" element={<FeedbackPage />} />
            <Route path="privacy" element={<Privacy />} />
            <Route path="terms" element={<Terms />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="forgot-password" element={<Forgot />} />
            <Route path="reset-password" element={<Reset />} />
            <Route path="verify-email" element={<VerifyEmail />} />
            <Route path="account" element={<Account />} />
            <Route path="account/verify" element={<Verify />} />
            <Route path="admin" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AppProvider>
    </MotionConfig>
  );
}
