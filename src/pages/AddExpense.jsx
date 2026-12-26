import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ExpenseForm from '../components/ExpenseForm';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';

const AddExpense = () => {
    const { bumpData, notify } = useApp();
    const navigate = useNavigate();
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (data) => {
        try {
            setIsSubmitting(true);
            await api.expenses.create(data);
            bumpData();
            notify('Expense saved');
            navigate('/');
        } catch (error) {
            notify(error.message || 'Failed to save expense', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="animate-fade-up space-y-6">
            <div>
                <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Add Expense</h1>
                <p className="text-t2 mt-1 text-sm">
                    Record spending against your monthly budget categories.
                </p>
            </div>
            <ExpenseForm onSubmit={handleSubmit} isSubmitting={isSubmitting} />
        </div>
    );
};

export default AddExpense;
