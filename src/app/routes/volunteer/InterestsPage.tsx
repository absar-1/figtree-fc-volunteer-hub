import React, { useState, useEffect } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CATEGORIES } from '@/lib/constants';
import { useVolunteerInterests } from '@/features/volunteer/useVolunteerInterests';
import {
  Shield,
  Coffee,
  Shovel,
  Wrench,
  PartyPopper,
  HandHelping,
  Check,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';

export function InterestsPage() {
  const {
    interests: savedInterests,
    loading,
    saving,
    error,
    saveInterests,
  } = useVolunteerInterests();

  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Synchronize state when interests load from Supabase
  useEffect(() => {
    if (savedInterests) {
      setSelectedInterests(savedInterests);
    }
  }, [savedInterests]);

  const categoryIcons: Record<string, React.ReactNode> = {
    Marshalling: <Shield className="w-5 h-5" />,
    'Canteen Assistance': <Coffee className="w-5 h-5" />,
    'Ground Preparation': <Shovel className="w-5 h-5" />,
    'Equipment Setup': <Wrench className="w-5 h-5" />,
    'Event Support': <PartyPopper className="w-5 h-5" />,
    'General Volunteering': <HandHelping className="w-5 h-5" />,
  };

  const toggleInterest = (category: string) => {
    setSelectedInterests((prev) =>
      prev.includes(category)
        ? prev.filter((c) => c !== category)
        : [...prev, category]
    );
  };

  const handleSave = async () => {
    setErrorMessage(null);
    const res = await saveInterests(selectedInterests);
    if (res.success) {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 4000);
    } else {
      setErrorMessage(res.error || 'Failed to save preferences.');
      setTimeout(() => setErrorMessage(null), 6000);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <PageHeader
        title="Volunteer Preferences"
        subtitle="Self-declare your volunteering interests to receive matched shift suggestions"
      />

      {savedNotice && (
        <div className="p-3 bg-success-bg border border-success-border rounded-lg text-success text-xs sm:text-sm font-medium flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>Your preferences have been updated in your profile. Matched duties are now highlighted on your Explore feed.</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-error-bg border border-error-border rounded-lg text-error text-xs sm:text-sm font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <Card className="bg-surface border-border shadow-xs">
        <CardHeader className="p-5 pb-3 space-y-1">
          <CardTitle className="text-base font-semibold">Select Your Areas of Interest</CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            These selections reflect your preferred club roles and are used strictly to highlight relevant opportunities on your feed.
            They are self-declared preferences, not verified qualifications or accreditations.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-5 pt-2 space-y-4">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-20 bg-surface-muted rounded-lg animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CATEGORIES.map((category) => {
                const isSelected = selectedInterests.includes(category);
                return (
                  <div
                    key={category}
                    onClick={() => toggleInterest(category)}
                    className={`p-4 rounded-lg border text-left cursor-pointer transition-all flex items-start gap-3 ${
                      isSelected
                        ? 'border-brand-primary bg-brand-primary/5 shadow-xs ring-1 ring-brand-primary'
                        : 'border-border bg-surface hover:bg-surface-hover'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-md shrink-0 ${
                        isSelected ? 'bg-brand-primary text-white' : 'bg-surface-muted text-foreground-muted'
                      }`}
                    >
                      {categoryIcons[category] || <HandHelping className="w-5 h-5" />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-foreground truncate">
                          {category}
                        </span>
                        {isSelected && <Check className="w-4 h-4 text-brand-primary shrink-0 ml-1" />}
                      </div>
                      <p className="text-[11px] text-foreground-muted mt-0.5 line-clamp-1">
                        {category === 'Marshalling' && 'Ground sideline & match supervision'}
                        {category === 'Canteen Assistance' && 'Serving snacks, drinks & BBQ'}
                        {category === 'Ground Preparation' && 'Nets, corner flags & line marking'}
                        {category === 'Equipment Setup' && 'Training cones, goals & balls'}
                        {category === 'Event Support' && 'Presentation nights & gala days'}
                        {category === 'General Volunteering' && 'Flexible help wherever needed'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-3 border-t border-border flex justify-end">
            <Button
              onClick={handleSave}
              disabled={saving || loading}
              className="bg-brand-primary hover:bg-brand-light text-white text-xs font-semibold px-6 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
