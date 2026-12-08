import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { CricketBallMark } from '@/components/cricket/CricketBallMark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { InlineAlert } from '@/components/ui/StateFeedback';
import { useAdminAuthActions, useAdminSession } from '@/hooks/useAdminAuth';
import { adminLoginSchema, type AdminLoginValues } from '@/schemas/adminSchemas';
import { ApiError } from '@/services/apiClient';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const sessionQuery = useAdminSession(true);
  const { loginMutation } = useAdminAuthActions();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminLoginValues>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  if (sessionQuery.isSuccess && sessionQuery.data) {
    const redirectTo =
      (location.state as { from?: string } | null)?.from || '/admin/dashboard';
    return <Navigate to={redirectTo} replace />;
  }

  const onSubmit = (values: AdminLoginValues) => {
    setAuthError(null);
    loginMutation.mutate(
      { identifier: values.identifier.trim(), password: values.password },
      {
        onSuccess: () => {
          const redirectTo =
            (location.state as { from?: string } | null)?.from || '/admin/dashboard';
          navigate(redirectTo, { replace: true });
        },
        onError: (err) => {
          setAuthError(
            err instanceof ApiError
              ? err.message
              : 'Unable to sign in. Please verify your connection and try again.',
          );
        },
      },
    );
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-turf-sage text-on-turf-sage turf-texture">
      <header className="bg-deep-pitch text-on-deep-pitch border-b border-boundary-sand px-4 md:px-8 h-16 md:h-20 flex items-center justify-between">
        <Link to="/" className="font-headline text-headline-sm uppercase tracking-widest">
          Tecton Turf
        </Link>
        <Link
          to="/"
          className="font-label text-label-sm md:text-label-md uppercase tracking-wider text-on-deep-pitch hover:text-warm-off-white underline underline-offset-4 md:no-underline min-h-[44px] inline-flex items-center"
        >
          Return to Public Site
        </Link>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 md:px-8 py-8 md:py-12">
        <Card emphasized className="w-full max-w-md p-6 md:p-8 flex flex-col gap-6">
          <div className="border-b border-boundary-sand pb-4 flex items-center justify-between">
            <div>
              <span className="font-label text-label-sm uppercase tracking-widest text-secondary-ink">
                Club Operations
              </span>
              <h1 className="font-display text-display-xl-mobile md:text-display-lg uppercase text-deep-pitch mt-1">
                Admin Access.
              </h1>
            </div>
            <CricketBallMark size="lg" />
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <FormField
              id="admin-identifier"
              label="Username or Email"
              required
              error={errors.identifier?.message}
            >
              <Input
                id="admin-identifier"
                type="text"
                autoComplete="username"
                placeholder="admin@tectonturf.club"
                hasError={Boolean(errors.identifier)}
                {...register('identifier')}
              />
            </FormField>

            <FormField
              id="admin-password"
              label="Password"
              required
              error={errors.password?.message}
            >
              <div className="relative flex items-center">
                <Input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  mono
                  className="pr-12"
                  placeholder="Enter staff password"
                  hasError={Boolean(errors.password)}
                  {...register('password')}
                />
                <div className="absolute right-0.5">
                  <IconButton
                    label={showPassword ? 'Hide password' : 'Show password'}
                    variant="ghost"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-5 h-5" aria-hidden="true" />
                    )}
                  </IconButton>
                </div>
              </div>
            </FormField>

            {authError && <InlineAlert tone="error">{authError}</InlineAlert>}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={loginMutation.isPending}
            >
              Login to Operations
            </Button>
          </form>
        </Card>
      </main>

      <footer className="bg-deep-pitch text-on-deep-pitch border-t border-boundary-sand px-4 md:px-8 py-5 text-body-sm text-center">
        Tecton Turf Club Administration · Authorized Staff Only
      </footer>
    </div>
  );
}
