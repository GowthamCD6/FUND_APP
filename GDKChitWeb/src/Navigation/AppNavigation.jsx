import React, { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import DefaultSidebar from '../components/Sidebar/DefaultSidebar.jsx';

// ── Admin Pages (lazy-loaded inside persistent sidebar/topbar shell) ──
const AdminTool = lazy(() => import('../pages/Admin/AdminTools/AdminTool.jsx'));
const AddUser = lazy(() => import('../pages/Admin/AdminTools/AddUser/AddUser.jsx'));
const CreateGroup = lazy(() => import('../pages/Admin/CreateGroup/CreateGroup.jsx'));
const Dashboard = lazy(() => import('../pages/Admin/Dashboard/Dashboard.jsx'));
const ManageGroups = lazy(() => import('../pages/Admin/ManageGroup/ManageGroups.jsx'));
const ManageUsers = lazy(() => import('../pages/Admin/ManageUser/ManageUsers.jsx'));
const Reports = lazy(() => import('../pages/Admin/Reports/Reports.jsx'));
const Chat = lazy(() => import('../pages/Admin/Chat/Chat.jsx'));
const UserLocation = lazy(() => import('../pages/Admin/UserLocation/UserLocation.jsx'));
const Auction = lazy(() => import('../pages/Admin/Auction/Auction.jsx'));
const BlockUser = lazy(() => import('../pages/Admin/BlockUser/BlockUser.jsx'));
const PasswordManagement = lazy(() => import('../pages/Admin/PasswordManagement/PasswordManagement.jsx'));
const Settings = lazy(() => import('../pages/Admin/Settings/Settings.jsx'));
const Defaulters = lazy(() => import('../pages/Admin/Defaulters/Defaulters.jsx'));
const DataExportPage = lazy(() => import('../pages/Admin/AdminTools/DataExport/DataExportPage.jsx'));
const OtpRequestsPage = lazy(() => import('../pages/Admin/AdminTools/OtpRequests/OtpRequestsPage.jsx'));
const AuctionSettingsPage = lazy(() => import('../pages/Admin/AdminTools/AuctionSettings/AuctionSettingsPage.jsx'));
const OfficeLocationPage = lazy(() => import('../pages/Admin/AdminTools/OfficeLocation/OfficeLocationPage.jsx'));
const DeviceRevocationPage = lazy(() => import('../pages/Admin/AdminTools/DeviceRevocation/DeviceRevocationPage.jsx'));
const MonthlyCollections = lazy(() => import('../pages/Admin/MonthlyCollections/MonthlyCollections.jsx'));

// ── User Pages (lazy-loaded inside persistent sidebar/topbar shell) ──
const UserHome = lazy(() => import('../pages/User/Home/Home.jsx'));
const Portfolio = lazy(() => import('../pages/User/Portfolio/Portfolio.jsx'));
const UserProfile = lazy(() => import('../pages/User/Profile/Profile.jsx'));
const UserChat = lazy(() => import('../pages/User/Chat/UserChat.jsx'));
const UserNotifications = lazy(() => import('../pages/User/Notifications/Notifications.jsx'));

// ── User Chit Pages ──
const JoinGroup = lazy(() => import('../pages/User/JoinGroup/JoinGroup.jsx'));
const GroupCard = lazy(() => import('../pages/User/GroupCard/GroupCard.jsx'));
const UserAuction = lazy(() => import('../pages/User/Auction/Auction.jsx'));
const Finance = lazy(() => import('../pages/User/Finance/Finance.jsx'));

// ── User Profile Sub-Pages ──
const AccountDetails = lazy(() => import('../pages/User/Profile/Pages/AccountDetails.jsx'));
const NomineeDetails = lazy(() => import('../pages/User/Profile/Pages/NomineeDetails.jsx'));
const SecurityPermission = lazy(() => import('../pages/User/Profile/Pages/SecurityPermission.jsx'));
const MyLocation = lazy(() => import('../pages/User/Profile/Pages/MyLocation.jsx'));
const AdminLocation = lazy(() => import('../pages/User/Profile/Pages/AdminLocation.jsx'));
const PrivacyPolicy = lazy(() => import('../pages/User/Profile/Pages/PrivacyPolicy.jsx'));
const HelpSupport = lazy(() => import('../pages/User/Profile/Pages/HelpSupport.jsx'));
const OTPRequests = lazy(() => import('../pages/User/Profile/Pages/OTPRequests.jsx'));
const LanguageSettings = lazy(() => import('../pages/User/Profile/Pages/LanguageSettings.jsx'));

// ── Public Pages ──
import Landing from '../pages/Landing/Landing.jsx';
import Login, { NotAuthorized, NotFound } from '../pages/Login/Login.jsx';
import TermsAndConditions from '../pages/Legal/TermsAndConditions.jsx';
import PublicPrivacyPolicy from '../pages/Legal/PrivacyPolicy.jsx';

/* ── Admin Protected Route (keeps sidebar/topbar mounted while session verifies) ── */
const AdminRoute = ({ children }) => {
  const { status, user, isAdminRole } = useAuth();
  if (status === 'loading') return children;
  if (status !== 'authed' || !user) return <Navigate to="/login" replace />;
  if (!isAdminRole(user?.role)) return <Navigate to="/unauthorized" replace />;
  return children;
};

/* ── User Protected Route (keeps sidebar/topbar mounted while session verifies) ── */
const UserRoute = ({ children }) => {
  const { status, user } = useAuth();
  if (status === 'loading') return children;
  if (status !== 'authed' || !user) return <Navigate to="/login" replace />;
  return children;
};

/* ── Smart Redirect after Login ── */
const SmartRedirect = () => {
  const { status, user, isAdminRole } = useAuth();

  if (status === 'authed') {
    if (isAdminRole(user?.role)) return <Navigate to="/admin/dashboard" replace />;
    return <Navigate to="/user/home" replace />;
  }

  // Render Landing page instantly while loading or if unauthenticated
  return <Landing />;
};

const AppNavigation = () => {
  return (
    <Routes>
      {/* ── Public ── */}
      <Route path="/" element={<SmartRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/unauthorized" element={<NotAuthorized />} />
      <Route path="/terms" element={<TermsAndConditions />} />
      <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
      <Route path="/privacy" element={<PublicPrivacyPolicy />} />
      <Route path="/privacy-policy" element={<PublicPrivacyPolicy />} />

      {/* ── Admin ── */}
      <Route
        path="/admin"
        element={<AdminRoute><DefaultSidebar /></AdminRoute>}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="reports" element={<Reports />} />
        <Route path="monthly-collections" element={<MonthlyCollections />} />
        <Route path="chat" element={<Chat />} />
        <Route path="users" element={<ManageUsers />} />
        <Route path="manage-groups" element={<ManageGroups />} />
        <Route path="defaulters" element={<Defaulters />} />
        <Route path="manage-users" element={<ManageUsers />} />
        <Route path="user-locations" element={<UserLocation />} />
        <Route path="create-group" element={<CreateGroup />} />
        <Route path="auction" element={<Auction />} />
        <Route path="groups" element={<Navigate to="/admin/auction" replace />} />
        <Route path="block-user" element={<BlockUser />} />
        <Route path="password-management" element={<PasswordManagement />} />
        <Route path="settings" element={<Settings />} />
        <Route path="admintool" element={<AdminTool />} />
        <Route path="admintool/create-group" element={<Navigate to="/admin/create-group" replace />} />
        <Route path="admintool/add-user" element={<AddUser />} />
        <Route path="add-user" element={<Navigate to="/admin/admintool/add-user" replace />} />
        <Route path="admintool/data-export" element={<DataExportPage />} />
        <Route path="admintool/otp-requests" element={<OtpRequestsPage />} />
        <Route path="admintool/auction-settings" element={<AuctionSettingsPage />} />
        <Route path="admintool/office-location" element={<OfficeLocationPage />} />
        <Route path="admintool/device-revocation" element={<DeviceRevocationPage />} />
        <Route path="device-revocation" element={<Navigate to="/admin/admintool/device-revocation" replace />} />
        <Route path="admintool/monthly-collections" element={<Navigate to="/admin/monthly-collections" replace />} />
        <Route path="admintool/manage-groups" element={<Navigate to="/admin/manage-groups" replace />} />
        <Route path="admintool/manage-users" element={<Navigate to="/admin/manage-users" replace />} />
        <Route path="admintool/block-user" element={<Navigate to="/admin/block-user" replace />} />
        <Route path="admintool/password-management" element={<Navigate to="/admin/password-management" replace />} />
        <Route path="admintool/user-locations" element={<Navigate to="/admin/user-locations" replace />} />
      </Route>

      {/* ── User ── */}
      <Route
        path="/user"
        element={<UserRoute><DefaultSidebar /></UserRoute>}
      >
        <Route index element={<Navigate to="home" replace />} />
        <Route path="home" element={<UserHome />} />
        <Route path="portfolio" element={<Portfolio />} />
        <Route path="chat" element={<UserChat />} />
        <Route path="notifications" element={<UserNotifications />} />
        <Route path="profile" element={<UserProfile />} />

        {/* Chit Actions */}
        <Route path="join-group" element={<JoinGroup />} />
        <Route path="group-card" element={<GroupCard />} />
        <Route path="auction" element={<UserAuction />} />
        <Route path="finance" element={<Finance />} />
        
        {/* Profile Sub-Pages */}
        <Route path="profile/account-details" element={<AccountDetails />} />
        <Route path="profile/nominee-details" element={<NomineeDetails />} />
        <Route path="profile/security-permission" element={<SecurityPermission />} />
        <Route path="profile/my-location" element={<MyLocation />} />
        <Route path="profile/admin-location" element={<AdminLocation />} />
        <Route path="profile/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="profile/help-support" element={<HelpSupport />} />
        <Route path="profile/otp-requests" element={<OTPRequests />} />
        <Route path="profile/language-settings" element={<LanguageSettings />} />
      </Route>

      {/* ── 404 ── */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default AppNavigation;