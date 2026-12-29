import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Public_Navbar from '../../public_store/components/public_navbar/Public_Navbar';
import { apiClient } from '../../../config/axios.config';
import { useAuthStore } from '../../../store/auth.store';
import './Redeem_Page.scss';

interface RedeemResult {
     book: { id: string; title: string; slug: string };
     alreadyRedeemed: boolean;
     usesLeft: number;
}

const Redeem_Page = () => {
     const navigate = useNavigate();
     const [searchParams] = useSearchParams();
     const user = useAuthStore((state) => state.user);
     const accessToken = useAuthStore((state) => state.accessToken);

     const [code, setCode] = useState('');
     const [isSubmitting, setIsSubmitting] = useState(false);
     const [error, setError] = useState('');
     const [result, setResult] = useState<RedeemResult | null>(null);

     // A code can arrive in the link we email out: /redeem?code=XXXX-XXXX-XXXX
     useEffect(() => {
          const fromLink = searchParams.get('code');
          if (fromLink) setCode(fromLink.toUpperCase());
     }, [searchParams]);

     const handleSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          const trimmed = code.trim().toUpperCase();
          if (!trimmed) {
               setError('Enter your access code.');
               return;
          }

          if (!accessToken) {
               // Keep the code so they land back here with it filled in.
               navigate(`/login?redirect=${encodeURIComponent(`/redeem?code=${trimmed}`)}`);
               return;
          }

          setIsSubmitting(true);
          setError('');
          try {
               const response = await apiClient.post<{
                    success: boolean;
                    message: string;
                    data: RedeemResult;
               }>('/access-codes/redeem', { code: trimmed });

               setResult(response.data.data);
               toast.success(response.data.message);
          } catch (err: any) {
               const message =
                    err.response?.data?.message || 'That code could not be redeemed.';
               setError(message);
          } finally {
               setIsSubmitting(false);
          }
     };

     return (
          <>
               <Public_Navbar />
               <main className="redeem_page">
                    <div className="redeem_page__card">
                         {result ? (
                              <>
                                   <div className="redeem_page__tick" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                             <path d="M20 6 9 17l-5-5" />
                                        </svg>
                                   </div>
                                   <h1 className="redeem_page__title">
                                        {result.alreadyRedeemed ? 'Already yours' : 'Added to your library'}
                                   </h1>
                                   <p className="redeem_page__lead">
                                        <strong>{result.book.title}</strong> is in your library to keep.
                                   </p>
                                   <div className="redeem_page__actions">
                                        <Link className="redeem_page__btn" to={`/reader/${result.book.id}`}>
                                             Start reading
                                        </Link>
                                        <Link className="redeem_page__btn redeem_page__btn--ghost" to="/user/dashboard">
                                             Go to my library
                                        </Link>
                                   </div>
                              </>
                         ) : (
                              <>
                                   <h1 className="redeem_page__title">Redeem an access code</h1>
                                   <p className="redeem_page__lead">
                                        Enter the code from your workshop or event email. The book is
                                        added to your library and stays there — yours to keep.
                                   </p>

                                   <form onSubmit={handleSubmit} className="redeem_page__form">
                                        <label htmlFor="redeem-code">Access code</label>
                                        <input
                                             id="redeem-code"
                                             type="text"
                                             value={code}
                                             onChange={(e) => setCode(e.target.value.toUpperCase())}
                                             placeholder="XXXX-XXXX-XXXX"
                                             autoComplete="off"
                                             spellCheck={false}
                                             disabled={isSubmitting}
                                        />
                                        {error && <p className="redeem_page__error">{error}</p>}

                                        <button
                                             type="submit"
                                             className="redeem_page__btn"
                                             disabled={isSubmitting}
                                        >
                                             {isSubmitting ? 'Checking...' : accessToken ? 'Redeem' : 'Sign in and redeem'}
                                        </button>
                                   </form>

                                   {!user && (
                                        <p className="redeem_page__hint">
                                             New here? <Link to="/signup">Create an account</Link> first —
                                             it takes a minute, and the code works either way.
                                        </p>
                                   )}
                              </>
                         )}
                    </div>
               </main>
          </>
     );
};

export default Redeem_Page;
