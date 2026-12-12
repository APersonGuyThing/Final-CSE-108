import AuthForm from '../components/AuthForm';

export default function Signup({ onAuth }) {
  return <AuthForm mode="signup" onAuth={onAuth} />;
}
