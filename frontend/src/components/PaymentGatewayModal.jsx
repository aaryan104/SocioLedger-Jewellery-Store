import React, { useEffect, useState } from 'react';
import { Building2, CreditCard, Lock, ShieldCheck, Smartphone, X } from 'lucide-react';
import { verifyPayment } from '../api';
import { formatINR } from '../utils/catalogue';

export default function PaymentGatewayModal({ session, company, onSuccess, onCancel }) {
  const [methodTab, setMethodTab] = useState(session?.order?.payment_method || 'upi');
  const [upiId, setUpiId] = useState('customer@upi');
  const [cardLast4, setCardLast4] = useState('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvv, setCardCvv] = useState('916');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return;
    setMethodTab(session.order?.payment_method || 'upi');
    setError('');

    if (session.gateway?.mode === 'razorpay' && session.gateway?.key_id) {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => {
        if (!window.Razorpay) return;
        const rzp = new window.Razorpay({
          key: session.gateway.key_id,
          amount: Math.round((session.gateway.amount || 0) * 100),
          currency: session.gateway.currency || 'INR',
          name: company?.company_name || 'SocioLedger Jewellery',
          description: `Order ${session.order.order_number}`,
          order_id: session.gateway.gateway_order_id,
          prefill: {
            name: session.order.customer_name,
            email: session.order.email,
            contact: session.order.phone,
          },
          theme: { color: '#d4a23a' },
          handler: async (resp) => {
            setBusy(true);
            try {
              const verified = await verifyPayment({
                order_number: session.order.order_number,
                payment_id: resp.razorpay_payment_id,
                gateway_order_id: resp.razorpay_order_id,
                razorpay_signature: resp.razorpay_signature,
                status: 'paid',
              });
              onSuccess(verified.order);
            } catch (err) {
              setError(err.response?.data?.detail || 'Payment signature verification failed.');
            } finally {
              setBusy(false);
            }
          },
          modal: {
            ondismiss: () => setError('Payment cancelled. You can retry below.'),
          },
        });
        rzp.open();
      };
      document.body.appendChild(script);
      return () => {
        document.body.removeChild(script);
      };
    }
    return undefined;
  }, [session, company, onSuccess]);

  if (!session) return null;
  const { order, gateway } = session;

  const completeSandbox = async (status) => {
    setBusy(true);
    setError('');
    try {
      const res = await verifyPayment({
        order_number: order.order_number,
        gateway_order_id: gateway.gateway_order_id,
        payment_id: status === 'paid' ? `pay_${Math.random().toString(36).slice(2, 12).toUpperCase()}` : '',
        status,
      });
      if (status === 'failed') {
        setError('Payment declined by gateway. Order saved as failed — try again.');
        return;
      }
      onSuccess(res.order);
    } catch (err) {
      setError(err.response?.data?.detail || 'Verification error. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Payment Gateway">
      <div className="gateway-modal glass-panel">
        <button type="button" className="icon-btn modal-close" onClick={onCancel} aria-label="Close payment">
          <X size={18} />
        </button>

        <div className="gateway-head">
          <div>
            <small className="eyebrow">
              <Lock size={11} /> SECURE CHECKOUT GATEWAY ({gateway.mode.toUpperCase()})
            </small>
            <h2>{company?.company_name || 'SocioLedger Store'}</h2>
            <p className="mono-sub">Order {order.order_number} · {gateway.gateway_order_id}</p>
          </div>
          <div className="gateway-amount">
            <small>PAYABLE</small>
            <strong className="mono gold-text">{formatINR(order.total_amount)}</strong>
          </div>
        </div>

        <div className="gateway-tabs">
          <button type="button" className={methodTab === 'upi' ? 'active' : ''} onClick={() => setMethodTab('upi')}>
            <Smartphone size={15} /> UPI / QR
          </button>
          <button type="button" className={methodTab === 'card' ? 'active' : ''} onClick={() => setMethodTab('card')}>
            <CreditCard size={15} /> Card
          </button>
          <button
            type="button"
            className={methodTab === 'netbanking' ? 'active' : ''}
            onClick={() => setMethodTab('netbanking')}
          >
            <Building2 size={15} /> NetBanking
          </button>
        </div>

        <div className="gateway-body">
          {methodTab === 'upi' && (
            <label>
              Enter UPI ID (GPay / PhonePe / Paytm)
              <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="name@upi" />
            </label>
          )}

          {methodTab === 'card' && (
            <div className="card-inputs">
              <label>
                Card Number
                <input value={cardLast4} onChange={(e) => setCardLast4(e.target.value)} />
              </label>
              <div className="card-split">
                <label>
                  Expiry
                  <input value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} />
                </label>
                <label>
                  CVV
                  <input type="password" value={cardCvv} onChange={(e) => setCardCvv(e.target.value)} />
                </label>
              </div>
            </div>
          )}

          {methodTab === 'netbanking' && (
            <label>
              Select Bank
              <select value={bankName} onChange={(e) => setBankName(e.target.value)}>
                <option>HDFC Bank</option>
                <option>ICICI Bank</option>
                <option>State Bank of India</option>
                <option>Axis Bank</option>
                <option>Kotak Mahindra Bank</option>
              </select>
            </label>
          )}

          <div className="gateway-breakdown">
            <div><span>Subtotal</span><b className="mono">{formatINR(order.subtotal_amount)}</b></div>
            <div><span>GST</span><b className="mono">{formatINR(order.gst_amount)}</b></div>
            <div><span>Total Payable</span><b className="mono gold-text">{formatINR(order.total_amount)}</b></div>
          </div>

          {error && <p className="error-text">{error}</p>}

          <div className="gateway-actions">
            <button type="button" disabled={busy} className="btn-gold lg full-w" onClick={() => completeSandbox('paid')}>
              <ShieldCheck size={16} /> {busy ? 'PROCESSING PAYMENT…' : `PAY ${formatINR(order.total_amount)} NOW`}
            </button>
            <button type="button" disabled={busy} className="btn-outline sm" onClick={() => completeSandbox('failed')}>
              Simulate Failed Payment
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
