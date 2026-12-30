import { Navigate, Outlet, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { AccountForm } from '../components/AccountForm';
import { Authenticator } from '../components/Authenticator';
import { CategoryForm } from '../components/BooksSettings';
import { ClashForm } from '../components/ClashForm';
import { AddPayment, EditPayment, Paste, Payment, RefundPayment } from '../components/EntryForm';
import { ImportForm } from '../components/ImportForm';
import { MatchForm } from '../components/MatchForm';
import { SubPage } from '../components/ui';
import { useBooks, useOpen } from '../lib/books';
import { useBack } from '../lib/nav';
import { ChangePassword, DeleteAccount, LinkPage, NewRecoveryCode } from './settings';

/** Every page that needs the books waits here, so a refresh never shows empty ones. */
export function WithBooks() {
  const { ready, problem } = useOpen();
  const back = useBack('/');
  if (ready) return <Outlet />;
  return (
    <SubPage title="Opening your books" onBack={back}>
      <p role="status" className="text-muted">{problem}</p>
    </SubPage>
  );
}
const useId = () => useParams({ strict: false }).id!;

export const AddPage = () => <AddPayment onClose={useBack('/')} />;
export const PastePage = () => <Paste onClose={useBack('/')} />;
export function PaymentPage() {
  const id = useId();
  return <Payment key={id} id={id} onClose={useBack('/activity')} />;
}
export function EditPaymentPage() {
  const id = useId();
  return <EditPayment id={id} onClose={useBack('/entries/$id', { id })} />;
}
export function RefundPage() {
  const id = useId();
  return <RefundPayment id={id} onClose={useBack('/entries/$id', { id })} />;
}

export const NewAccountPage = () => <AccountForm onClose={useBack('/accounts')} />;
export const NewPersonPage = () => <AccountForm kind="person" onClose={useBack('/people')} />;
export function EditAccountPage() {
  const id = useId();
  const [exists] = useState(useBooks().accounts.has(id));
  const back = useBack('/accounts/$id', { id });
  return exists ? <AccountForm id={id} onClose={back} /> : <Navigate to="/accounts" replace />;
}
export function MatchPage() {
  const id = useId();
  const back = useBack('/accounts/$id', { id });
  return useBooks().accounts.has(id) ? <MatchForm id={id} onClose={back} /> : <Navigate to="/accounts" replace />;
}
export function ImportPage() {
  const id = useId();
  const back = useBack('/accounts/$id', { id });
  return useBooks().accounts.has(id) ? <ImportForm id={id} onClose={back} /> : <Navigate to="/accounts" replace />;
}
export const NewCategoryPage = () => <CategoryForm onClose={useBack('/settings')} />;
export function EditCategoryPage() {
  const id = useId();
  const [exists] = useState(useBooks().categories.has(id));
  const back = useBack('/settings');
  return exists ? <CategoryForm id={id} onClose={back} /> : <Navigate to="/settings" replace />;
}

export const PasswordPage = () => <ChangePassword onClose={useBack('/settings')} />;
export const AuthenticatorPage = () => <Authenticator onClose={useBack('/settings')} />;
export const RecoveryCodePage = () => <NewRecoveryCode onClose={useBack('/settings')} />;
export const DeleteAccountPage = () => <DeleteAccount onClose={useBack('/settings')} />;
export const ShareLinkPage = () => <LinkPage onClose={useBack('/settings')} />;

export function ClashPage() {
  // The one it opened with: settling it brings up the next while this page is leaving.
  const [clash] = useState(useOpen().clashes[0]);
  const back = useBack('/');
  return clash ? <ClashForm clash={clash} onClose={back} /> : <Navigate to="/" replace />;
}
