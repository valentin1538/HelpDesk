import { useState } from 'react';
import { CircleAlert, MailCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import http from '../api/http.js';
import FormField from '../components/FormField.jsx';
import AuthLayout from '../components/layout/AuthLayout.jsx';
import Button from '../components/ui/Button.jsx';

/**
 * Mot de passe oublié — étape 1 : l'email reçoit un lien valable 30 minutes.
 * Le message de confirmation est le même que le compte existe ou non (aucun email n'est révélé).
 */
export default function ForgotPasswordPage() {
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email ?? '');
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await http.post('/auth/forgot-password', { email });
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <AuthLayout title="Vérifiez vos emails" subtitle={`Demande envoyée pour ${email}.`}>
        <div className="auth-sent">
          <MailCheck size={40} aria-hidden="true" />
          <p>
            Si un compte existe pour cette adresse, vous allez recevoir un lien pour choisir un
            nouveau mot de passe. Il est valable 30 minutes.
          </p>
        </div>
        <p className="auth-switch">
          <Link to="/login">Retour à la connexion</Link>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Mot de passe oublié"
      subtitle="Indiquez votre email : nous vous envoyons un lien pour en choisir un nouveau."
    >
      <form onSubmit={handleSubmit} noValidate>
        {error && !error.details && (
          <p className="alert" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            {error.message}
          </p>
        )}
        <FormField
          label="Email professionnel"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="prenom.nom@entreprise.fr"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={error?.details?.email}
          required
          autoFocus
        />
        <Button type="submit" size="lg" block loading={submitting}>
          Envoyer le lien
        </Button>
      </form>
      <p className="auth-switch">
        <Link to="/login">Retour à la connexion</Link>
      </p>
    </AuthLayout>
  );
}
