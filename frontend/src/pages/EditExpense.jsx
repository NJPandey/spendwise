import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ExpenseForm from '../components/ExpenseForm';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';

const EditExpense = () => {
    const { id } = useParams();
    const { bumpData, notify } = useApp();
    const navigate = useNavigate();
    const [expense, setExpense] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        let active = true;
        api.expenses
            .get(id)
            .then((res) => {
                if (active) setExpense(res.data);
            })
            .catch(() => {
                if (active) {
                    notify('Expense not found', 'error');
                    navigate('/expenses');
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [id, navigate, notify]);

    const handleSubmit = async (data) => {
        try {
            setIsSubmitting(true);
            await api.expenses.update(id, data);
            bumpData();
            notify('Expense updated');
            navigate('/expenses');
        } catch (error) {
            notify(error.message || 'Failed to update expense', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (loading) {
        return <div className="p-12 text-center text-slate-400">Loading expense...</div>;
    }

    if (!expense) return null;

    return (
        <div className="animate-fade-up space-y-6">
            <div>
                <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Edit Expense</h1>
                <p className="text-t2 mt-1 text-sm">Update details and keep your monthly totals accurate.</p>
            </div>
            <ExpenseForm
                initialData={expense}
                onSubmit={handleSubmit}
                isSubmitting={isSubmitting}
                title="Edit Expense Details"
                submitLabel="Update Expense"
            />
        </div>
    );
};

export default EditExpense;
