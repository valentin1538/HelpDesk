import { useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router';
import FormField from '../components/FormField.jsx';
import AuthLayout from '../components/layout/AuthLayout.jsx';
import Button from '../components/ui/Button.jsx';
import { homePathFor } from '../context/AuthContext.js';
import { useAuth } from '../hooks/useAuth.js';

/**
 * Mot de passe oublié — étape 2 : nouveau mot de passe, avec le jeton du lien reçu par mail.
 * Réussite : la session s'ouvre et les sessions ouvertes ailleurs sont fermées.
 */
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { resetPassword, user, status } = useAuth();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'authenticated' && submitting) {
    return <Navigate to={homePathFor(user.role)} replace />;
  }

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    if (form.password !== form.confirm) {
      setError({ details: { confirm: 'Les deux mots de passe ne correspondent pas' } });
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(token, form.password);
    } catch (err) {
      setError(err);
      setSubmitting(false);
    }
  }

  const invalidLink =
    !token || ['INVALID_RESET_TOKEN'].includes(error?.code) || error?.details?.token;

  return (
    <AuthLayout title="Nouveau mot de passe" subtitle="Choisissez le mot de passe de votre compte.">
      {invalidLink ? (
        <p className="alert" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          Ce lien est invalide ou a expiré. <Link to="/forgot-password">Refaire une demande</Link>
        </p>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          {error && !error.details && (
            <p className="alert" role="alert">
              <CircleAlert size={16} aria-hidden="true" />
              {error.message}
            </p>
          )}
          <FormField
            label="Nouveau mot de passe"
            name="password"
            type="password"
            autoComplete="new-password"
            hint="8 caractères au moins, dont une lettre et un chiffre."
            value={form.password}
            onChange={update}
            error={error?.details?.password}
            required
            autoFocus
          />
          <FormField
            label="Confirmer le mot de passe"
            name="confirm"
            type="password"
            autoComplete="new-password"
            value={form.confirm}
            onChange={update}
            error={error?.details?.confirm}
            required
          />
          <Button type="submit" size="lg" block loading={submitting}>
            Enregistrer et me connecter
          </Button>
        </form>
      )}
      <p className="auth-switch">
        <Link to="/login">Retour à la connexion</Link>
      </p>
    </AuthLayout>
  );
}
