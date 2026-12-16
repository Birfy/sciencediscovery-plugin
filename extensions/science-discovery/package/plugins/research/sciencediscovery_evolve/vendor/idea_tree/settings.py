"""Idea Tree configuration shared by the adapter and the optional HTTP server."""
from pydantic import BaseModel, Field, model_validator
from .templates import INTENSITIES, TEMPLATES


class Settings(BaseModel):
    templateId: str = 'scientific-hypothesis-general/v1'
    explorationIntensity: str = 'standard'
    maxRounds: int = Field(default=3, ge=1, le=100)
    candidatesPerRound: int = Field(default=3, ge=1, le=20)
    maxSearchRounds: int = Field(default=10, ge=1, le=10000)
    maxNodes: int = Field(default=100, ge=2, le=10000)
    maxDepth: int = Field(default=5, ge=1, le=20)
    maxActiveDirections: int = Field(default=3, ge=1, le=20)
    pruneMinAssessments: int = Field(default=3, ge=1, le=100)
    pruneScoreGap: float = Field(default=2.5, ge=0, le=9)
    maxTokens: int | None = Field(default=None, ge=1)
    designSystemPrompt: str | None = Field(default=None, max_length=24000)
    aggregatorSystemPrompt: str | None = Field(default=None, max_length=24000)
    propagateInsightSystemPrompt: str | None = Field(default=None, max_length=24000)
    assessorActivity: dict = Field(default_factory=dict)
    assessorStability: dict = Field(default_factory=dict)
    assessorSustainability: dict = Field(default_factory=dict)
    scoreDirection: str = 'maximize'

    @model_validator(mode='after')
    def weights(self):
        if self.templateId not in TEMPLATES or self.explorationIntensity not in INTENSITIES:
            raise ValueError('Unknown research template or exploration intensity')
        weights = [c.get('weight', w) for c, w in zip([self.assessorActivity, self.assessorStability, self.assessorSustainability], [.35, .35, .30])]
        if any(isinstance(w, bool) or not isinstance(w, (float, int)) or not 0 <= w <= 1 for w in weights) or abs(sum(weights) - 1) > 1e-6:
            raise ValueError('Assessment weights must sum to 1')
        for cfg in [self.assessorActivity, self.assessorStability, self.assessorSustainability]:
            for key in ['systemPrompt', 'scoringCriteria']:
                if key in cfg and (not isinstance(cfg[key], str) or len(cfg[key]) > 24000):
                    raise ValueError(f'Invalid {key}')
        return self
