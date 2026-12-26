import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';

const NotFound = () => (
    <div className="py-16 flex items-center justify-center animate-fade-up">
        <Card className="max-w-md w-full p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--surface-active)] text-teal-500 flex items-center justify-center mx-auto">
                <Compass className="w-6 h-6" />
            </div>
            <div>
                <h1 className="text-xl font-bold font-display text-t1">Page not found</h1>
                <p className="text-sm text-t2 mt-1">
                    That link doesn’t exist in SpendWise. Let’s take you back to your overview.
                </p>
            </div>
            <Link to="/" className="inline-block">
                <Button pill>Back to Overview</Button>
            </Link>
        </Card>
    </div>
);

export default NotFound;
